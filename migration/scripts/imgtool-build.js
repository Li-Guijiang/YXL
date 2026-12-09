// 照片压缩脚本：统一转成 Web 尺寸、剥离 EXIF、生成渐进式 JPEG
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const SRC = 'C:/Users/59957/Desktop/杨小丽的照片';
const OUT = 'D:/WorkBuddy/2026-12-08-23-15-49/public/images';

// 已筛选：排除他人打码、玩笑滤镜、过度亲密构图的照片
const MAP = [
  ['5aa029ffdd989feb7d615f98c1b227e5.jpg', 'yxl-01'],
  ['e279c619d346911fdc56675e732d463b.jpg', 'yxl-02'],
  ['09f3762b0e0fa6382ecdf94188e9f671.jpg', 'yxl-03'],
  ['d2ca6d172c274c543df79002a32fcff6.jpg', 'yxl-04'],
  ['47d90f31313df72026f9e23474796ced.jpg', 'yxl-05'],
  ['83a47cae5c1b23817ad7a07feba2abe6.jpg', 'yxl-06'],
  ['cadf2761c6063bd884c87d12d98d2bc9.jpg', 'yxl-07'],
  ['0bd0057b74d7c5e41e3d979ca77a263b.jpg', 'yxl-08'],
  ['57438a26416b63f8194ff4846b4940be.jpg', 'yxl-09'],
];

// 头像单独裁切为正方形
const AVATAR_SRC = '0bd0057b74d7c5e41e3d979ca77a263b.jpg';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [src, name] of MAP) {
    const info = await sharp(path.join(SRC, src))
      .rotate()
      .resize({ width: 900, withoutEnlargement: true })
      .jpeg({ quality: 76, progressive: true, mozjpeg: true })
      .toFile(path.join(OUT, name + '.jpg'));
    console.log(name, info.width + 'x' + info.height, Math.round(info.size / 1024) + 'KB');
  }
  const av = await sharp(path.join(SRC, AVATAR_SRC))
    .rotate()
    .resize({ width: 320, height: 320, fit: 'cover', position: 'top' })
    .jpeg({ quality: 80, progressive: true, mozjpeg: true })
    .toFile(path.join(OUT, 'yxl-avatar.jpg'));
  console.log('avatar', av.width + 'x' + av.height, Math.round(av.size / 1024) + 'KB');
})();
