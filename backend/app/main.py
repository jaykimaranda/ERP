from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse

from app.dependencies import save_cookies
from app.problem import Problem
from app.routers import auth, users

app = FastAPI(title="Small ERP")
app.include_router(auth.router)
app.include_router(users.router)


@app.middleware("http")
async def cookies_and_origin(request: Request, call_next):
    # Another website must not be able to act as the person who is logged in.
    # The setup screen is the exception: it needs no login, and CORS limits it to this computer.
    foreign = request.headers.get("sec-fetch-site") in ("cross-site", "same-site")
    if foreign and request.method != "GET" and request.url.path != "/api/setup":
        return JSONResponse({"message": "This request came from another website."}, 403)
    response = await call_next(request)
    if hasattr(request.state, "tokens"):
        save_cookies(request, response, request.state.tokens)
    response.headers["Cache-Control"] = "no-store"
    return response


# The screens use /api on their own address, so only the first setup needs this.
app.add_middleware(
    CORSMiddleware, allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+", allow_methods=["POST"], allow_headers=["content-type"]
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])


@app.exception_handler(Problem)
def show_problem(_: Request, problem: Problem) -> JSONResponse:
    return JSONResponse({"message": problem.message, "field": problem.field}, problem.status)


MESSAGES = {
    "name": "Enter a name, up to 80 characters.",
    "username": "Use 3 to 30 letters, numbers, dots, dashes or underscores.",
    "role": "Choose Admin or Staff.",
}


@app.exception_handler(RequestValidationError)
def show_invalid(_: Request, error: RequestValidationError) -> JSONResponse:
    # Never sends back what was typed, because it may hold a password.
    first = error.errors()[0]
    field = str(first["loc"][-1])
    ours = first.get("ctx", {}).get("error")
    message = str(ours) if isinstance(ours, ValueError) else MESSAGES.get(field, "Something in this form isn't right.")
    return JSONResponse({"message": message, "field": field}, 422)
