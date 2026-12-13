/** 原版带底图的配色。仅从固定资源取图，导入的主题不能指定 URL。 */
export function codeBackground({ theme, colors }: { theme: string; colors: { background?: string } }, asset: (path: string) => string) {
  if (colors.background) return;
  switch (theme) {
    case 'gradient-dark': return 'linear-gradient(160deg, #652487 0%, #443ac3 35%, #0174b7 68%, #04988e 100%)';
    case 'gradient-light': return 'linear-gradient(295deg, #f9ccff 0%, #e6bbf9 11%, #9ec6f9 32%, #55e6ee 60%, #91f5d1 74%, #f9ffbf 98%)';
    case 'brown-paper': return 'url("' + asset('/code-textures/brown-papersq.png') + '")';
    case 'pojoaque':
    case 'pojoaque.jpg': return 'url("' + asset('/code-textures/pojoaque.jpg') + '")';
  }
}
