SET NAMES utf8mb4;
START TRANSACTION;

/* ============ 1. 站点品牌配置 ============ */
INSERT INTO site_config (`key`, value, description, updated_at) VALUES
  ('site_title',       '"YXL · 专属站点"', '站点标题', NOW()),
  ('site_description', '"杨小丽的专属站点 —— 记录成长碎片、备赛日常与一些想说的话"', '站点描述', NOW()),
  ('icp_number',       '"黔ICP备2026016307号-2"', 'ICP备案号', NOW()),
  ('icp_link',         '"https://beian.miit.gov.cn/"', '备案链接', NOW())
ON DUPLICATE KEY UPDATE value = VALUES(value), updated_at = NOW();

/* ============ 2. 分类 ============ */
UPDATE category SET name = '日常' WHERE id = 2;
UPDATE category SET name = '备赛' WHERE id = 3;
UPDATE category SET name = '记录' WHERE id = 4;

/* ============ 3. 清空旧内容 ============ */
DELETE FROM post_tag;
DELETE FROM comment;
DELETE FROM post;
DELETE FROM chatter_comment;
DELETE FROM chatter;

/* ============ 4. 新文章 ============ */
INSERT INTO post (title, slug, description, content, cover, category_id, status, is_pinned, views, likes, word_count, reading_time, published_at, created_at, updated_at) VALUES
('这条路由，只开放给你', 'yxl-route',
 '一条没有公开导航入口的专属地址',
 '## 这是一条专属路由\n\n这是一条只分配给你的路由，没有公开导航入口。\n\n以生日为起点，在这里存放一些细碎的记录、成长片段和祝福。以后会慢慢更新，就像一个只属于你的小型存档点。\n\n## 关于这个站点\n\n站点挂在 `liguijiang.com/yxl`，重新搭了一遍：\n\n- 手机竖屏优先，卡片式布局，留白给足；\n- 文章、碎片、照片墙、留言各自独立，互不打扰；\n- 所有内容长期保留，不设过期。\n\n## 访问权限\n\n```http\nGET /yxl            →  200 OK\nscope : private     auth : permanent\nuptime: always      cold-start: none\n```\n\n这条路由不做公开推广，也不会随缓存一起被清理。',
 '/yxl/images/yxl/yxl-03.jpg', 2, 'published', TRUE, 0, 0, 320, 2, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),

('生日快乐，新的一岁', 'birthday-2026',
 '写在生日这天的话',
 '生日快乐。\n\n愿新的一岁，写的代码无 Bug，做的项目全上线，所有努力都有正向反馈，万事皆返回 `200 OK`。\n\n新的一岁，继续闪闪发光。\n\n> 这条专属路由，权限永久开放给你。',
 '/yxl/images/yxl/yxl-02.jpg', 2, 'published', FALSE, 0, 0, 120, 1, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

('关于认真备赛这件事', 'about-training',
 '记录下来的一些闪光点',
 '认真备赛的专注、遇到问题的沉稳、一步步往前走的韧劲，都是很亮眼的闪光点。\n\n遇到卡住的地方，先沉住气，把问题拆小，再一点点往前推。这样的节奏，比一时的灵光更可靠。\n\n一起调试过的代码、讨论过的方案、攻克过的难题，这些扎实又闪光的日常，都值得被好好保存。\n\n愿你一直走在自己的节奏里，明亮又自在。',
 '/yxl/images/yxl/yxl-06.jpg', 3, 'published', FALSE, 0, 0, 260, 2, NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 6 HOUR);

/* ============ 5. 说说（碎片） ============ */
INSERT INTO chatter (content, images, mood, likes, comments_count, status, created_at, updated_at) VALUES
('站点上线了，地址是 liguijiang.com/yxl。这条路由只开放给你。', '[]', '', 3, 0, 'published', NOW() - INTERVAL 3 HOUR, NOW() - INTERVAL 3 HOUR),
('备赛的方案改到第三版才觉得顺手，前两版也没白写，至少把坑先踩了一遍。', '[]', '', 5, 0, 'published', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
('今天把纠缠很久的问题拆开，发现只是少了一个边界判断。有些事果然要慢一点看。', '[]', '', 4, 0, 'published', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
('傍晚路过操场，天很好看，顺手拍了一张存进来。', '[]', '', 6, 0, 'published', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 3 DAY),
('记一句：慢慢来，比较快。', '[]', '', 2, 0, 'published', NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 5 DAY),
('生日这天，祝新的一岁万事顺意，所有请求都返回 200 OK。', '[]', '', 9, 0, 'published', NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY);

/* ============ 6. 相册与照片 ============ */
DELETE FROM photo;
DELETE FROM album;

INSERT INTO album (title, description, cover, photo_count, sort, created_at, updated_at)
VALUES ('她的日常', '一些被随手拍下的时刻，先放在这里存档', '/yxl/images/yxl/yxl-03.jpg', 9, 0, NOW(), NOW());
SET @aid = LAST_INSERT_ID();

INSERT INTO photo (album_id, url, caption, orientation, sort, created_at) VALUES
(@aid, '/yxl/images/yxl/yxl-01.jpg', '', 'portrait', 1, NOW()),
(@aid, '/yxl/images/yxl/yxl-02.jpg', '', 'portrait', 2, NOW()),
(@aid, '/yxl/images/yxl/yxl-03.jpg', '', 'portrait', 3, NOW()),
(@aid, '/yxl/images/yxl/yxl-04.jpg', '', 'portrait', 4, NOW()),
(@aid, '/yxl/images/yxl/yxl-05.jpg', '', 'portrait', 5, NOW()),
(@aid, '/yxl/images/yxl/yxl-06.jpg', '', 'portrait', 6, NOW()),
(@aid, '/yxl/images/yxl/yxl-07.jpg', '', 'portrait', 7, NOW()),
(@aid, '/yxl/images/yxl/yxl-08.jpg', '', 'portrait', 8, NOW()),
(@aid, '/yxl/images/yxl/yxl-09.jpg', '', 'portrait', 9, NOW());

/* ============ 7. 清空与旧站相关的友链、收藏 ============ */
DELETE FROM friend_link;
DELETE FROM bookmark_site;
DELETE FROM bookmark_category;

COMMIT;

/* ============ 8. 结果核对 ============ */
SELECT 'post' AS t, COUNT(*) AS n FROM post
UNION ALL SELECT 'chatter', COUNT(*) FROM chatter
UNION ALL SELECT 'photo', COUNT(*) FROM photo
UNION ALL SELECT 'album', COUNT(*) FROM album
UNION ALL SELECT 'friend_link', COUNT(*) FROM friend_link
UNION ALL SELECT 'bookmark_site', COUNT(*) FROM bookmark_site;
