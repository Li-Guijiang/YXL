// siteConfig.ts - 全站配置中心（YXL 专属站点版）

export const siteConfig = {
  // 网站标题与博主信息
  title: "YXL · 专属站点",
  url: "https://liguijiang.com/yxl",
  authorName: "杨小丽",
  bio: "这里是杨小丽的专属站点，存放成长碎片、备赛日常与一些想说的话",

  // 头像设置
  avatarUrl: "/yxl/images/yxl-avatar.jpg",

  // 背景设置（支持图片 webp/jpg 或视频 mp4，动态壁纸）
  useGradient: false,
  themeColors: ["#5ee0d6", "#6aa8ff", "#a78bfa", "#c9d8f2"],
  bgPoster: "",
  bgImages: [
    "/yxl/videos/bg1.mp4",
    "/yxl/videos/bg2.mp4",
    "/yxl/videos/bg3.mp4",
  ],

  // 默认封面图
  defaultPostCover: "/yxl/images/default-cover.jpg",

  // 照片墙预览图
  photoWallImage: "/yxl/images/photo-wall.jpg",

  // 云音乐配置（专属站点不绑定他人歌单，留空由页面展示占位状态）
  cloudMusicPlaylistId: "",
  cloudMusicIds: [],

  // 后端接口前缀：整站挂在 /yxl 下，接口同源走 /yxl/api
  apiBaseUrl: "/yxl",

  // 社交链接
  social: {
    github: "https://github.com/Li-Guijiang/YXL",
    gitee: "",
    google: "",
    email: "",
    qq: "",
    wechat: "",
  },

  // 站点信息
  buildDate: "2026-12-08T12:00:00",
  footerBadges: [
    { name: "Next.js", color: "text-sky-500" },
    { name: "React 19", color: "text-cyan-400" },
    { name: "Tailwind 4", color: "text-teal-400" },
  ],
  // 备案号
  icpConfig: {
    name: "黔ICP备2026016307号-1",
    link: "https://beian.miit.gov.cn/",
  },
  // 公安联网备案（贵公网安备 520522022522645号）
  gonganConfig: {
    name: "贵公网安备520522022522645号",
    link: "https://www.beian.gov.cn/portal/registerSystemInfo?recordcode=520522022522645",
    badgeImage: "/yxl/gongan-beian.png",
  },
  moeIcpConfig: {
    name: "",
    link: "",
  },

  // 分类标题
  chatterTitle: "碎片",
  chatterDescription: "成长、备赛与日常的碎片记录",
};
