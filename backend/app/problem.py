class Problem(Exception):
    """Something the person should read. `field` is the box it belongs under."""

    def __init__(self, status: int, message: str, field: str | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.field = field
