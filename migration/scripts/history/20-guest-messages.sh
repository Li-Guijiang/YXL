#!/bin/bash
set -uo pipefail
BE=/www/wwwroot/yxl/Kirameku-backend
FE=/www/wwwroot/yxl/Kirameku
TS=$(date +%Y%m%d-%H%M%S)
BK=/www/backup/yxl-edit-$TS
mkdir -p "$BK"
cp "$BE/app/models/message.py" "$BE/app/schemas/comment.py" "$BE/app/services/message_service.py" "$BK/"
cp "$FE/app/messages/page.tsx" "$FE/app/api/messages.ts" "$BK/"
echo "改动前备份：$BK"

echo "=== 1. 模型加昵称与头像字段 ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku-backend/app/models/message.py"
s = io.open(p, encoding="utf-8").read()
if "nickname" not in s:
    s = s.replace(
        '    content: str = Field(sa_type=Text)',
        '    content: str = Field(sa_type=Text)\n'
        '    nickname: str = Field(default="", max_length=50)\n'
        '    avatar: str = Field(default="", max_length=500)'
    )
    io.open(p, "w", encoding="utf-8").write(s)
    print("模型已加字段")
else:
    print("模型已有字段，跳过")
PY

echo "=== 2. 数据结构 ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku-backend/app/schemas/comment.py"
s = io.open(p, encoding="utf-8").read()
if "nickname" not in s:
    s = s.replace(
        "class MessageCreate(BaseModel):\n    content: str\n    parent_id: int | None = None",
        "class MessageCreate(BaseModel):\n    content: str\n    parent_id: int | None = None\n    nickname: str = ''\n    avatar: str = ''"
    )
    s = s.replace(
        "class MessageOut(BaseModel):\n    id: int\n    github_user_id: int | None\n    parent_id: int | None\n    content: str\n    ip: str = \"\"",
        "class MessageOut(BaseModel):\n    id: int\n    github_user_id: int | None\n    parent_id: int | None\n    content: str\n    nickname: str = ''\n    avatar: str = ''\n    ip: str = \"\""
    )
    io.open(p, "w", encoding="utf-8").write(s)
    print("数据结构已更新")
else:
    print("数据结构已含 nickname，跳过")
PY

echo "=== 3. 服务层：允许匿名并写入昵称 ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku-backend/app/services/message_service.py"
s = io.open(p, encoding="utf-8").read()

old = '''    """创建留言（需要 GitHub 登录）"""
    if not github_user:
        raise HTTPException(401, "请先登录 GitHub")
'''
new = '''    """创建留言：已登录用户沿用 GitHub 身份，游客使用自填昵称"""
    content = (data.content or "").strip()
    if not content:
        raise HTTPException(400, "留言内容不能为空")
    if len(content) > 500:
        raise HTTPException(400, "留言内容过长")
    nickname = (data.nickname or "").strip()[:20]
    avatar = (data.avatar or "").strip()[:500]
'''
if old in s:
    s = s.replace(old, new)
    print("  已放开登录限制")
else:
    print("  未匹配到限制片段")

s = s.replace(
    '''    msg = Message(
        github_user_id=github_user.id,
        parent_id=data.parent_id,
        content=data.content,
        ip=ip,
    )''',
    '''    msg = Message(
        github_user_id=github_user.id if github_user else None,
        parent_id=data.parent_id,
        content=content,
        nickname=nickname or ("访客" if not github_user else ""),
        avatar=avatar,
        ip=ip,
    )'''
)

s = s.replace(
    '''        "content": msg.content,
        "ip": msg.ip,''',
    '''        "content": msg.content,
        "nickname": msg.nickname or (gh_user.login if gh_user else "访客"),
        "avatar": msg.avatar or (gh_user.avatar if gh_user else ""),
        "ip": msg.ip,'''
)
io.open(p, "w", encoding="utf-8").write(s)
print("  服务层已更新")
PY

echo "=== 4. 数据库加列 ==="
cat > /tmp/alter_message.sql <<'SQL'
ALTER TABLE message
  ADD COLUMN nickname VARCHAR(50) NOT NULL DEFAULT '',
  ADD COLUMN avatar VARCHAR(500) NOT NULL DEFAULT '';
SHOW COLUMNS FROM message;
SQL
bash /root/dbrun.sh /tmp/alter_message.sql 2>&1 | tail -6

echo "=== 5. 前端：去掉登录门槛、增加昵称、补兜底 ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku/app/messages/page.tsx"
s = io.open(p, encoding="utf-8").read()
orig = s

# 5.1 允许游客输入
s = s.replace("disabled={!user}", "disabled={false}")
s = s.replace(
    '''              placeholder={
                user
                  ? replyTo
                    ? "写下你的回复..."
                    : "说点什么吧..."
                  : "登录后即可留言..."
              }''',
    '''              placeholder={replyTo ? "写下你的回复..." : "说点什么吧..."}'''
)

# 5.2 昵称输入框
s = s.replace(
    '''          <div className="p-3 md:p-4">
            <textarea''',
    '''          <div className="p-3 md:p-4">
            {!user && (
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="你的昵称（可留空）"
                maxLength={16}
                className="w-full mb-2 pb-2 bg-transparent border-b border-slate-200/60 dark:border-white/10 text-xs md:text-sm text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
              />
            )}
            <textarea'''
)

# 5.3 提交时带上昵称
s = s.replace(
    '''      const newMsg = await createMessage({
        content: inputValue.trim(),
        parent_id: replyTo?.id,
      });''',
    '''      const newMsg = await createMessage({
        content: inputValue.trim(),
        parent_id: replyTo?.id,
        nickname: nickname.trim() || undefined,
      });'''
)

# 5.4 头像与昵称兜底
s = s.replace('src={msg.github_user.avatar}', 'src={msg.avatar || msg.github_user?.avatar || "/yxl/images/avatar-yxl.jpg"}')
s = s.replace('alt={msg.github_user.login}', 'alt={msg.nickname || msg.github_user?.login || "访客"}')
s = s.replace('{msg.github_user?.login ?? "匿名用户"}', '{msg.nickname || msg.github_user?.login || "访客"}')
s = s.replace('src={reply.github_user.avatar}', 'src={reply.avatar || reply.github_user?.avatar || "/yxl/images/avatar-yxl.jpg"}')
s = s.replace('alt={reply.github_user.login}', 'alt={reply.nickname || reply.github_user?.login || "访客"}')
s = s.replace('{reply.github_user?.login ?? "匿名用户"}', '{reply.nickname || reply.github_user?.login || "访客"}')
s = s.replace('{replyTo.github_user?.login ?? "匿名"}', '{replyTo.nickname || replyTo.github_user?.login || "访客"}')
s = s.replace('map.set(r.id, r.github_user?.login ?? "匿名用户");', 'map.set(r.id, r.nickname || r.github_user?.login || "访客");')

# 5.5 昵称 state
if "const [nickname, setNickname]" not in s:
    s = s.replace(
        "  const [inputValue, setInputValue] = useState(\"\");",
        "  const [inputValue, setInputValue] = useState(\"\");\n  const [nickname, setNickname] = useState(\"\");",
        1
    )
io.open(p, "w", encoding="utf-8").write(s)
print("  messages 页面：%s" % ("已更新" if s != orig else "未变化"))
PY

python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku/app/api/messages.ts"
s = io.open(p, encoding="utf-8").read()
if "nickname?" not in s:
    s = s.replace(
        "  github_user: GitHubUser | null;\n  replies: MessageItem[];",
        "  github_user: GitHubUser | null;\n  nickname?: string;\n  avatar?: string;\n  replies: MessageItem[];"
    )
    s = s.replace(
        "export function createMessage(data: {\n  content: string;\n  parent_id?: number;\n}) {",
        "export function createMessage(data: {\n  content: string;\n  parent_id?: number;\n  nickname?: string;\n}) {"
    )
    io.open(p, "w", encoding="utf-8").write(s)
    print("  类型定义已更新")
else:
    print("  类型已含 nickname")
PY

echo "=== 6. 校验 ==="
grep -n "nickname" "$BE/app/models/message.py" "$BE/app/schemas/comment.py" "$BE/app/services/message_service.py" | head -8
grep -n "nickname\|avatar-yxl" "$FE/app/messages/page.tsx" | head -10
