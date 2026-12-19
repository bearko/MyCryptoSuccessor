/** 組み立てのときに作る、あとから足す地図の絵の一覧（vite.config.ts の islandArt） */
declare module 'virtual:island-art' {
  const files: Set<string>;
  export default files;
}
