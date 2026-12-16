def test_register_ok(client):
    r = client.post("/users/register", json={"username": "alice", "password": "secret123"})
    assert r.status_code == 201
    assert r.json()["username"] == "alice"
    assert "password" not in r.json()          # 不能泄露密码字段（含哈希）


def test_register_duplicate(client):
    client.post("/users/register", json={"username": "alice", "password": "secret123"})
    r = client.post("/users/register", json={"username": "alice", "password": "secret123"})
    assert r.status_code == 409                # 资源冲突：用户名已存在


def test_login_wrong_password(client):
    client.post("/users/register", json={"username": "alice", "password": "secret123"})
    r = client.post("/users/login", data={"username": "alice", "password": "wrong"})
    assert r.status_code == 401


def test_register_short_password(client):
    r = client.post("/users/register", json={"username": "alice", "password": "1"})
    assert r.status_code == 422


def test_refresh_token_rotation(client):
    client.post("/users/register", json={"username": "alice", "password": "secret123"})
    login_res = client.post("/users/login", data={"username": "alice", "password": "secret123"})
    assert login_res.status_code == 200
    tokens = login_res.json()
    assert "access_token" in tokens and "refresh_token" in tokens

    # 用 refresh_token 换取新的一对 token
    refresh_res = client.post("/users/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert refresh_res.status_code == 200
    new_tokens = refresh_res.json()
    assert new_tokens["access_token"] != tokens["access_token"]
    assert new_tokens["refresh_token"] != tokens["refresh_token"]

    # 旧的 refresh_token 已被轮换删除，不能再次使用
    reuse_res = client.post("/users/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert reuse_res.status_code == 401

    # 新的 access_token 可以正常访问受保护接口
    todos_res = client.get("/todos", headers={"Authorization": f"Bearer {new_tokens['access_token']}"})
    assert todos_res.status_code == 200


def test_logout_revokes_access_and_refresh_tokens(client):
    client.post("/users/register", json={"username": "alice", "password": "secret123"})
    tokens = client.post("/users/login", data={"username": "alice", "password": "secret123"}).json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    # 登出前可以正常访问
    assert client.get("/todos", headers=headers).status_code == 200

    # 登出（同时吊销 access 和 refresh）
    logout_res = client.post(
        "/users/logout",
        headers=headers,
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert logout_res.status_code == 200

    # 登出后原 access_token 立即失效
    assert client.get("/todos", headers=headers).status_code == 401
    # 原 refresh_token 也无法再刷新
    assert client.post("/users/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401


def test_refresh_token_cannot_be_used_as_access_token(client):
    client.post("/users/register", json={"username": "alice", "password": "secret123"})
    tokens = client.post("/users/login", data={"username": "alice", "password": "secret123"}).json()

    r = client.get("/todos", headers={"Authorization": f"Bearer {tokens['refresh_token']}"})
    assert r.status_code == 401