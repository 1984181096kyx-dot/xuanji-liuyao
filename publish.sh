#!/usr/bin/env python3
"""用 GitHub REST API 把当前仓库发布为新公开仓库（无需直连 github.com）。
用法：GITHUB_TOKEN=ghp_xxx python3 publish.sh [仓库名]
"""
import base64, json, os, subprocess, sys, urllib.request, urllib.error

REPO = sys.argv[1] if len(sys.argv) > 1 else "xuanji-liuyao"
TOKEN = os.environ.get("GITHUB_TOKEN", "").strip()
API = "https://api.github.com"
if not TOKEN:
    sys.exit("请先设置 GITHUB_TOKEN")

def api(method, path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(API + path, data=body, method=method, headers={
        "Accept": "application/vnd.github+json",
        "Authorization": "Bearer " + TOKEN,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "xuanji-liuyao-publish",
        "Content-Type": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r) if r.status != 204 else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:500]
        sys.exit(f"{method} {path} -> {e.code}: {detail}")

user = api("GET", "/user")
owner = user["login"]
print("账号:", owner)

try:
    repo = api("GET", f"/repos/{owner}/{REPO}")
    print("仓库已存在:", repo["html_url"])
except SystemExit:
    repo = api("POST", "/user/repos", {
        "name": REPO, "private": False, "auto_init": False,
        "description": "玄机六爻：离线版周易六爻排盘与解卦 Android 应用",
    })
    print("已创建:", repo["html_url"])

files = subprocess.check_output(["git", "ls-files"], text=True).splitlines()
print("上传文件数:", len(files))
tree = []
for path in files:
    with open(path, "rb") as f:
        content = base64.b64encode(f.read()).decode()
    blob = api("POST", f"/repos/{owner}/{REPO}/git/blobs", {"content": content, "encoding": "base64"})
    mode = "100755" if (os.stat(path).st_mode & 0o111) else "100644"
    tree.append({"path": path, "mode": mode, "type": "blob", "sha": blob["sha"]})

try:
    base_commit = api("GET", f"/repos/{owner}/{REPO}/git/ref/heads/main")["object"]["sha"]
except SystemExit:
    base_commit = None

tree_req = {"tree": tree}
if base_commit:
    tree_req["base_tree"] = base_commit
new_tree = api("POST", f"/repos/{owner}/{REPO}/git/trees", tree_req)
commit_req = {
    "message": "Release 玄机六爻 v3.2 source and Android WebView shell",
    "tree": new_tree["sha"],
}
if base_commit:
    commit_req["parents"] = [base_commit]
commit = api("POST", f"/repos/{owner}/{REPO}/git/commits", commit_req)
if base_commit:
    api("PATCH", f"/repos/{owner}/{REPO}/git/refs/heads/main", {"sha": commit["sha"]})
else:
    api("POST", f"/repos/{owner}/{REPO}/git/refs", {"ref": "refs/heads/main", "sha": commit["sha"]})
print("已推送:", repo["html_url"])
