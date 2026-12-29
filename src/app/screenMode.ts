// 全画面と横持ち。使えるかは機種名ではなく、その場の機能で判断する(iPhoneのブラウザは、動画以外を全画面にできない)
export const canFull = (): boolean => document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === 'function';
/** ブラウザの帯が出ていない状態。ホーム画面のアイコンから開いたときも含む */
export const isFull = (): boolean => !!document.fullscreenElement || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** 全画面にし、できる機種では横向きに固定する。全画面を断られたら false */
export async function enterFull(): Promise<boolean> {
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { return false; }
  // 固定できない機種では、持ち替えてもらう
  try { await (screen.orientation as unknown as { lock(o: string): Promise<void> }).lock('landscape'); } catch { /* 全画面だけでも続ける */ }
  return true;
}
