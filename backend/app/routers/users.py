"""The Users page. Everything here is for admins only."""

from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app import supabase
from app.activity import write_log
from app.database import transaction
from app.dependencies import Admin, admin_only, by
from app.people import DEMO_EMAIL, NewPassword, PersonName, Role, Username, add_user
from app.problem import Problem

# On the whole router, so a request added later can't forget the check.
router = APIRouter(prefix="/api/users", dependencies=[Depends(admin_only)])


class User(BaseModel):
    id: str
    username: str
    name: str
    role: Role
    active: bool
    demo: bool = False


class NewUser(BaseModel):
    name: PersonName
    username: Username
    password: NewPassword
    role: Role


class UserChange(BaseModel):
    """Only what was edited, so an old page can't switch someone back on."""

    name: PersonName | None = None
    role: Role | None = None
    active: bool | None = None


class PasswordChange(BaseModel):
    password: NewPassword


COLUMNS = f"""id::text, username, name, role, active,
    exists (select from auth.users a where a.id = users.id and a.email = '{DEMO_EMAIL}') as demo"""


@router.get("")
def list_users() -> list[User]:
    with transaction() as db:
        rows = db.execute(f"select {COLUMNS} from public.users order by active desc, lower(name)").fetchall()
    return [User(**row) for row in rows]


@router.post("", status_code=201)
def create_user(person: NewUser, admin: Admin) -> User:
    with transaction() as db:
        user_id = add_user(
            db, name=person.name, username=person.username, password=person.password, role=person.role, by=(admin.id, admin.name)
        )
    return User(id=user_id, username=person.username, name=person.name, role=person.role, active=True)


@router.put("/{user_id}")
def change_user(user_id: UUID, change: UserChange, admin: Admin) -> User:
    with transaction() as db:
        # Changes to users take turns, so two admins can't switch each other off.
        db.execute("lock table public.users in exclusive mode")
        old = db.execute(f"select {COLUMNS} from public.users where id = %s", (user_id,)).fetchone()
        if not old:
            raise Problem(404, "This user can't be found.")
        name, role, active = (old[key] if (value := getattr(change, key)) is None else value for key in ("name", "role", "active"))
        if old["id"] == admin.id and (role != old["role"] or not active):
            raise Problem(400, "You can't change your own role or switch yourself off. Ask another admin.")

        if old["demo"] and role != "staff":
            raise Problem(400, "The demo account always stays staff.")

        parts = []
        if name != old["name"]:
            parts.append(f"Name: {old['name']} → {name}")
        if role != old["role"]:
            parts.append(f"Role: {old['role']} → {role}")
        if active != old["active"]:
            parts.append("Switched on" if active else "Switched off")
        if not parts:
            return User(**old)

        new = db.execute(
            f"update public.users set name = %s, role = %s, active = %s where id = %s returning {COLUMNS}",
            (name, role, active, user_id),
        ).fetchone()
        if not db.execute("select 1 from public.users where role = 'admin' and active limit 1").fetchone():
            raise Problem(400, "There must be at least one admin.")
        write_log(db, by(admin), "Users", "updated", name, ", ".join(parts))
    return User(**new)


@router.put("/{user_id}/password", status_code=204)
def reset_password(user_id: UUID, change: PasswordChange, admin: Admin) -> None:
    with transaction() as db:
        user = db.execute(f"select {COLUMNS} from public.users where id = %s", (user_id,)).fetchone()
        if not user:
            raise Problem(404, "This user can't be found.")
        if user["demo"]:
            raise Problem(400, "The demo account has no password to change.")
        # Only that it changed. The password itself is never written down.
        write_log(db, by(admin), "Users", "reset the password of", user["name"])
        supabase.set_password(str(user_id), change.password)
