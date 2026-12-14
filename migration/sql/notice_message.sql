-- 开发者公告专属留言板（SQLModel 启动时会自动 create_all，本文件仅作参考）
CREATE TABLE IF NOT EXISTS `notice_message` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `nickname` VARCHAR(20) NOT NULL DEFAULT '',
  `content` TEXT NOT NULL,
  `ip` VARCHAR(45) NOT NULL DEFAULT '',
  `status` VARCHAR(20) NOT NULL DEFAULT 'approved',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_notice_message_status` (`status`),
  KEY `ix_notice_message_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
