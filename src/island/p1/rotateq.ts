/** 束 Q（R7-08）：横持ちの札を出す高さ・向き（rotate.css の @media と同じ）。本体が起動の束で読む（依存なし。uix/screens/rotate.ts の札の出し入れは CSS） */
export const ROTATE_QUERY = '(orientation: landscape) and (max-height: 500px)';
let mq: MediaQueryList | null = null;
/** 札が出ている（時間を止める） */
export const rotateHeld = () => !!(mq ??= typeof matchMedia === 'function' ? matchMedia(ROTATE_QUERY) : null)?.matches;
