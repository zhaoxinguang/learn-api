import argparse
import json
from pathlib import Path

import requests


def main() -> None:
    parser = argparse.ArgumentParser(description="准备压测账号、初始 Todo 数据并导出 Token 池")
    parser.add_argument("--host", default="http://127.0.0.1:8000", help="目标服务地址")
    parser.add_argument("--users", type=int, default=5, help="压测账号数量（默认 5，不触发登录 IP 限流）")
    parser.add_argument("--todos-per-user", type=int, default=30, help="每个账号预置的 Todo 条数")
    parser.add_argument("--prefix", default="loadtest_", help="压测用户名前缀")
    parser.add_argument("--password", default="LoadTest123!", help="压测账号密码")
    parser.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parent / "loadtest_tokens.json"),
        help="导出的 Token JSON 文件路径",
    )
    args = parser.parse_args()

    host = args.host.rstrip("/")
    session = requests.Session()
    session.trust_env = False  # 直连目标服务器，避免走本机系统代理干扰压测
    tokens: list[dict[str, str]] = []

    for i in range(args.users):
        username = f"{args.prefix}{i}"
        reg = session.post(
            f"{host}/users/register",
            json={"username": username, "password": args.password},
            timeout=10,
        )
        if reg.status_code not in (201, 409):
            raise RuntimeError(f"注册 {username} 失败: {reg.status_code} {reg.text}")

        login = session.post(
            f"{host}/users/login",
            data={"username": username, "password": args.password},
            timeout=10,
        )
        if login.status_code != 200:
            raise RuntimeError(f"登录 {username} 失败: {login.status_code} {login.text}")

        access_token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {access_token}"}

        existing = session.get(f"{host}/todos?limit=1", headers=headers, timeout=10)
        existing.raise_for_status()
        current_total = int(existing.json()["total"])
        to_create = max(args.todos_per_user - current_total, 0)

        for idx in range(to_create):
            r = session.post(
                f"{host}/todos",
                json={"title": f"seed-{username}-{idx}", "done": idx % 2 == 0},
                headers=headers,
                timeout=10,
            )
            r.raise_for_status()

        tokens.append({"username": username, "access_token": access_token})
        print(f"[OK] {username}: 已有 {current_total} 条，新增 {to_create} 条 Todo")

    out_path = Path(args.out)
    out_path.write_text(json.dumps(tokens, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"已写入 {len(tokens)} 个账号 Token 到 {out_path}")


if __name__ == "__main__":
    main()
