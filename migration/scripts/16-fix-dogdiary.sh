#!/bin/bash
# 首页「舔狗日记」组件依赖外部接口 v2.xxapi.cn，接口不稳定时显示「获取失败」，
# 且文案调性与站点「温暖正向」的定位不符。
# 改为本地内置的正向短句池「今日一句」，随机切换，零外部依赖。
set -uo pipefail
FE=/www/wwwroot/yxl/Kirameku
F="$FE/components/home/DogDiary.tsx"
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p /www/backup/yxl-edit
cp "$F" "/www/backup/yxl-edit/DogDiary.$STAMP.tsx.bak"

cat > "$F" <<'EOF'
"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

/**
 * 首页「今日一句」卡片。
 *
 * 早期版本依赖外部接口获取随机文案，接口不可用时会显示「获取失败」，
 * 且内容调性与本站「温暖正向」的定位不符。现改为本地内置短句池，
 * 零外部依赖，随机切换，保证任何网络环境下都能稳定展示。
 */
const QUOTES: string[] = [
  "把方案再打磨一遍，离能落地就更近一点。",
  "遇到问题先沉住气，再一点点拆开。",
  "今天多写对一行，明天就少查一次错。",
  "慢一点没关系，方向对了就好。",
  "所有认真准备过的时刻，都会在需要的时候派上用场。",
  "把难的事情拆小，就没有那么难了。",
  "连续的正向反馈，来自一次次把细节做扎实。",
  "专注本身就是一种很有力量的状态。",
  "允许自己休息，也是长期主义的一部分。",
  "今天也要记得给自己一点肯定。",
  "代码会报错，但努力不会白费。",
  "稳住节奏，比一时的冲刺更可靠。",
];

export default function DogDiary() {
  const [text, setText] = useState("");
  const [showModal, setShowModal] = useState(false);

  const pick = useCallback(() => {
    setText((prev) => {
      if (QUOTES.length === 1) return QUOTES[0];
      let next = prev;
      /* 避免连续两次抽到同一句 */
      while (next === prev) {
        next = QUOTES[Math.floor(Math.random() * QUOTES.length)];
      }
      return next;
    });
  }, []);

  useEffect(() => {
    setText(QUOTES[Math.floor(Math.random() * QUOTES.length)]);
  }, []);

  return (
    <>
      <div
        onClick={() => setShowModal(true)}
        className="w-full h-[160px] md:h-[220px] rounded-3xl bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 shadow-xl p-3 md:p-6 flex flex-col justify-between transition-all duration-700 hover:scale-[1.01] cursor-pointer group overflow-hidden"
      >
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-black text-pink-500 dark:text-pink-400 tracking-widest uppercase bg-white/50 dark:bg-slate-900/50 px-2 py-0.5 rounded-sm shadow-sm">
              今日一句
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                pick();
              }}
              title="换一句"
              aria-label="换一句"
              className="p-1.5 rounded-lg text-slate-400 hover:text-pink-500 hover:bg-white/50 dark:hover:bg-slate-700/50 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed line-clamp-5 transition-colors duration-700">
            {text || "加载中..."}
          </p>
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-3 self-end">
          点击查看全文
        </p>
      </div>

      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            onClick={() => setShowModal(false)}
          >
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md glass-card p-8 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  今日一句
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  title="关闭"
                  aria-label="关闭"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-700/50 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <p className="text-base text-slate-700 dark:text-slate-300 font-medium leading-relaxed mb-6">
                {text || "加载中..."}
              </p>
              <button
                type="button"
                onClick={pick}
                className="w-full py-2.5 rounded-xl bg-pink-500 text-white font-bold text-sm hover:bg-pink-600 transition-colors"
              >
                换一句
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
EOF
echo "  已重写 DogDiary.tsx"

echo "=== 串行重建 ==="
cd "$FE"
pm2 stop yxl-frontend >/dev/null 2>&1
pm2 stop yxl-backend  >/dev/null 2>&1
systemctl stop mysqld 2>/dev/null
sleep 3
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
./node_modules/.bin/next build > /www/wwwroot/yxl/build-diary.log 2>&1
echo "  退出码 $?"
if [ ! -f .next/BUILD_ID ]; then
  echo "  构建失败："; tail -20 /www/wwwroot/yxl/build-diary.log
  systemctl start mysqld; sleep 3
  pm2 start yxl-backend >/dev/null 2>&1; pm2 restart yxl-frontend >/dev/null 2>&1
  exit 1
fi
systemctl start mysqld; sleep 4
pm2 start yxl-backend >/dev/null 2>&1
pm2 restart yxl-frontend >/dev/null 2>&1
sleep 12
echo "=== 验收 ==="
for p in /yxl /yxl/messages /yxl/music; do
  printf '  %-14s %s\n' "$p" "$(curl -s -o /dev/null -k -m 20 -H 'Host: liguijiang.com' -w '%{http_code}' "https://127.0.0.1$p")"
done
echo "  外部接口残留：$(grep -roh 'xxapi' $FE/components 2>/dev/null | wc -l)"
