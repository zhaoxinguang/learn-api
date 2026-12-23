def test_projects_crud_and_summary(client, alice):
    # 1) 创建项目
    res = client.post(
        "/projects",
        json={
            "name": "learn-api",
            "description": "FastAPI + Vue3 全栈进度管理",
            "status": "active",
            "repo_url": "https://github.com/zhaoxinguang/learn-api",
            "target_date": "2027-01-31",
        },
        headers=alice,
    )
    assert res.status_code == 201
    proj = res.json()
    assert proj["name"] == "learn-api"
    assert proj["latest_progress"] == 0
    assert proj["log_count"] == 0
    assert proj["todo_total"] == 0
    project_id = proj["id"]

    # 2) 创建 2 条进度日志，验证最新进度聚合
    log1 = client.post(
        f"/projects/{project_id}/logs",
        json={"title": "完成后端异步化", "content": "psycopg + redis.asyncio", "stage": "dev", "progress_percent": 40},
        headers=alice,
    )
    assert log1.status_code == 201
    log2 = client.post(
        f"/projects/{project_id}/logs",
        json={"title": "上线监控看板", "content": "Prometheus + Grafana", "stage": "deploy", "progress_percent": 75},
        headers=alice,
    )
    assert log2.status_code == 201

    # 3) 关联 2 条 Todo（1 条已完成，1 条待办）
    t1 = client.post("/todos", json={"title": "写项目进度接口", "done": True, "project_id": project_id}, headers=alice)
    t2 = client.post("/todos", json={"title": "写 Vue3 前端", "done": False, "project_id": project_id}, headers=alice)
    assert t1.status_code == 201 and t2.status_code == 201
    assert t1.json()["project_id"] == project_id

    # 4) 验证单项目详情、列表搜索与工作台统计
    detail = client.get(f"/projects/{project_id}", headers=alice).json()
    assert detail["latest_progress"] == 75
    assert detail["log_count"] == 2
    assert detail["todo_total"] == 2
    assert detail["todo_done"] == 1

    listed = client.get("/projects?status=active&q=learn", headers=alice).json()
    assert listed["total"] == 1
    assert listed["items"][0]["latest_progress"] == 75

    summary = client.get("/projects/summary", headers=alice).json()
    assert summary["total_projects"] == 1
    assert summary["active_projects"] == 1
    assert summary["completed_projects"] == 0
    assert summary["logs_last_7_days"] == 2
    assert summary["todo_total"] == 2
    assert summary["todo_done"] == 1

    # 5) 验证按 project_id 过滤 Todo
    proj_todos = client.get(f"/todos?project_id={project_id}", headers=alice).json()
    assert proj_todos["total"] == 2

    # 6) 更新项目与进度日志
    updated_proj = client.put(f"/projects/{project_id}", json={"status": "paused"}, headers=alice)
    assert updated_proj.status_code == 200
    assert updated_proj.json()["status"] == "paused"

    updated_log = client.put(
        f"/projects/{project_id}/logs/{log2.json()['id']}",
        json={"progress_percent": 80, "stage": "review"},
        headers=alice,
    )
    assert updated_log.status_code == 200
    assert updated_log.json()["progress_percent"] == 80
    assert client.get(f"/projects/{project_id}", headers=alice).json()["latest_progress"] == 80

    # 7) 删除项目后，关联 Todo 保留但 project_id 置空（ON DELETE SET NULL）
    assert client.delete(f"/projects/{project_id}", headers=alice).status_code == 204
    assert client.get(f"/projects/{project_id}", headers=alice).status_code == 404
    orphan_todo = client.get(f"/todos/{t1.json()['id']}", headers=alice)
    assert orphan_todo.status_code == 200
    assert orphan_todo.json()["project_id"] is None


def test_project_logs_cursor_pagination_and_stage_filter(client, alice):
    project_id = client.post("/projects", json={"name": "tracker"}, headers=alice).json()["id"]
    for i in range(5):
        stage = "dev" if i % 2 == 0 else "test"
        r = client.post(
            f"/projects/{project_id}/logs",
            json={"title": f"step-{i}", "stage": stage, "progress_percent": (i + 1) * 20},
            headers=alice,
        )
        assert r.status_code == 201

    seen = []
    cursor = None
    pages = 0
    while True:
        url = f"/projects/{project_id}/logs?limit=2" + (f"&cursor={cursor}" if cursor else "")
        res = client.get(url, headers=alice)
        assert res.status_code == 200
        body = res.json()
        pages += 1
        seen.extend(item["id"] for item in body["items"])
        if not body["has_more"]:
            assert body["next_cursor"] is None
            break
        cursor = body["next_cursor"]

    assert pages == 3
    assert len(seen) == 5
    assert len(set(seen)) == 5

    dev_only = client.get(f"/projects/{project_id}/logs?stage=dev", headers=alice).json()
    assert len(dev_only["items"]) == 3
    assert all(x["stage"] == "dev" for x in dev_only["items"])


def test_project_cross_user_isolation_and_todo_ownership(client, alice):
    project_id = client.post("/projects", json={"name": "alice-secret"}, headers=alice).json()["id"]
    client.post("/users/register", json={"username": "bob", "password": "secret123"})
    bob_token = client.post("/users/login", data={"username": "bob", "password": "secret123"}).json()["access_token"]
    bob = {"Authorization": f"Bearer {bob_token}"}

    # Bob 不能查看、修改、写日志或将自己的 Todo 挂载到 Alice 的项目
    assert client.get(f"/projects/{project_id}", headers=bob).status_code == 404
    assert client.put(f"/projects/{project_id}", json={"name": "hacked"}, headers=bob).status_code == 404
    assert (
        client.post(f"/projects/{project_id}/logs", json={"title": "hack", "progress_percent": 50}, headers=bob).status_code
        == 404
    )
    assert client.post("/todos", json={"title": "steal", "project_id": project_id}, headers=bob).status_code == 404


def test_project_validation_and_users_me(client, alice):
    me = client.get("/users/me", headers=alice)
    assert me.status_code == 200
    assert me.json()["username"] == "alice"

    bad_url = client.post(
        "/projects",
        json={"name": "bad", "repo_url": "javascript:alert(1)"},
        headers=alice,
    )
    assert bad_url.status_code == 422

    project_id = client.post("/projects", json={"name": "valid"}, headers=alice).json()["id"]
    bad_pct = client.post(
        f"/projects/{project_id}/logs",
        json={"title": "overflow", "progress_percent": 150},
        headers=alice,
    )
    assert bad_pct.status_code == 422
