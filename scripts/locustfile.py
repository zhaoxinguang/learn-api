import json
import os
from pathlib import Path
import random

from locust import HttpUser, between, task
from locust.exception import StopUser

DEFAULT_TOKENS_FILE = Path(__file__).resolve().parent / "loadtest_tokens.json"


def _load_token_pool() -> list[dict[str, str]]:
    path = Path(os.getenv("LOADTEST_TOKENS_FILE", str(DEFAULT_TOKENS_FILE)))
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, list) and data:
            return data
    return []


TOKEN_POOL = _load_token_pool()


class TodoApiUser(HttpUser):
    wait_time = between(0.05, 0.2)

    def on_start(self) -> None:
        self.client.trust_env = False  # 直连目标服务器，避免走本机系统代理引入额外延迟
        if TOKEN_POOL:
            account = random.choice(TOKEN_POOL)
            self.headers = {"Authorization": f"Bearer {account['access_token']}"}
            return

        username = f"loadtest_{random.randint(0, 4)}"
        r = self.client.post(
            "/users/login",
            data={"username": username, "password": "LoadTest123!"},
            name="/users/login",
        )
        if r.status_code != 200:
            print(f"登录失败 ({r.status_code}): {username}，请先运行 scripts/create_user.py 生成 Token 池")
            raise StopUser()
        self.headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

    @task(4)
    def list_todos_cursor(self) -> None:
        r = self.client.get(
            "/todos/cursor?limit=20",
            headers=self.headers,
            name="/todos/cursor (page 1)",
        )
        if r.status_code == 200:
            body = r.json()
            cursor = body.get("next_cursor")
            if body.get("has_more") and cursor:
                self.client.get(
                    f"/todos/cursor?limit=20&cursor={cursor}",
                    headers=self.headers,
                    name="/todos/cursor (page 2)",
                )

    @task(2)
    def list_todos_offset(self) -> None:
        self.client.get(
            "/todos?limit=20&offset=0&sort=-created_at",
            headers=self.headers,
            name="/todos (offset)",
        )

    @task(2)
    def todo_write_lifecycle(self) -> None:
        title = f"bench-{random.randint(1, 100000)}"
        create_res = self.client.post(
            "/todos",
            json={"title": title, "done": False},
            headers=self.headers,
            name="/todos [POST]",
        )
        if create_res.status_code != 201:
            return
        todo_id = create_res.json()["id"]

        self.client.get(
            f"/todos/{todo_id}",
            headers=self.headers,
            name="/todos/{id} [GET]",
        )
        self.client.put(
            f"/todos/{todo_id}",
            json={"title": f"{title}-done", "done": True},
            headers=self.headers,
            name="/todos/{id} [PUT]",
        )
        self.client.delete(
            f"/todos/{todo_id}",
            headers=self.headers,
            name="/todos/{id} [DELETE]",
        )

    @task(1)
    def health_check(self) -> None:
        self.client.get("/health", name="/health")
