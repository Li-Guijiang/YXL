/**
 * cnCities 最近邻解析测试。
 *
 * 运行方式（在服务器上，需先编译 TS）：
 *   cd /www/wwwroot/yxl/Kirameku
 *   ./node_modules/.bin/tsc components/widgets/toolbox/cnCities.ts \
 *       --module commonjs --target es2020 --outDir /tmp
 *   node migration/scripts/19-test-cities.cjs
 *
 * 判定标准：
 *   1. 城市中心的坐标必须解析回同名城市；
 *   2. 近郊坐标允许偏移，但不得跨市；
 *   3. 远离任何城市的坐标与境外坐标必须返回 null，交由调用方按 IP 兜底。
 */
const { resolveCity, CITY_COUNT } = require("/tmp/cnCities.js");

const cases = [
  ["贵阳（市中心）", 26.647, 106.63, "贵阳"],
  ["北京（市中心）", 39.904, 116.407, "北京"],
  ["上海（市中心）", 31.23, 121.47, "上海"],
  ["遵义（近郊）", 27.7, 106.9, "遵义"],
  ["深圳（市区）", 22.55, 114.05, "深圳"],
  ["塔克拉玛干腹地（无城市）", 39.0, 83.5, null],
  ["东京（境外）", 35.68, 139.76, null],
];

console.log("城市总数:", CITY_COUNT);
let pass = 0;
for (const [name, lat, lon, expect] of cases) {
  const hit = resolveCity(lat, lon);
  const got = hit ? hit.name : null;
  const ok = got === expect;
  if (ok) pass += 1;
  const extra = hit ? `（${hit.distanceKm} km）` : "";
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} -> ${got}${extra}  期望 ${expect}`);
}
console.log(`\n通过 ${pass}/${cases.length}`);
process.exit(pass === cases.length ? 0 : 1);
