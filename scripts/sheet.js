// 開發用：把一招在不同時間的畫面排成一張圖。用法：dev 頁主控台 (await import('/scripts/sheet.js')).sheet(招式編號, [秒數…])
export async function sheet(i, times, cols = 2, W = 590) {
  const a = window.jy.arena, src = window.jy.renderer.domElement, H = Math.round(W * src.height / src.width), c = document.createElement('canvas'); c.width = W * cols; c.height = H * Math.ceil(times.length / cols); const g = c.getContext('2d');
  a.speed = 1; a.reset(); a.enter(); void a.cast(i); let last = 0;
  for (let k = 0; k < times.length; k++) { const n = Math.round((times[k] - last) * 30); last = times[k]; await window.jy.run(n / 30); const x = (k % cols) * W, y = Math.floor(k / cols) * H; g.drawImage(src, x, y, W, H); g.fillStyle = '#fff'; g.font = '18px sans-serif'; g.fillText(times[k] + 's', x + 8, y + H - 10); }
  a.speed = 0; let o = document.getElementById('sheet'); if (!o) { o = document.createElement('img'); o.id = 'sheet'; o.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#222;z-index:99'; o.onclick = () => { o.remove(); a.speed = 1; }; document.body.append(o); } o.src = c.toDataURL('image/jpeg', 0.92);
}
