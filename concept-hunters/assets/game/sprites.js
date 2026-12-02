const portrait = [
  '.................', '......HHHHH......', '....HHHHHHHHH....',
  '...HHHHHHHHHHH...', '...HHSSSSSHHHH...', '...HSSSSSSSHHH...',
  '...HSSSSSSSSHH...', '...HSESSSESSHH...', '....SSSSSSSSH....',
  '....SSSMSSSS.....', '.....SSSSSS......', '......SSSS.......',
  '....AAASSSAAA....', '...AAAAAAAAAAA...', '..AAAACCCCAAAA...',
  '..AAAACCCCAAAA...', '..AAAACCCCAAAA...', '..AAAACCCCAAAA...',
  '..AAAACCCCAAAA...', '..AAAACCCCAAAA...',
];

export const avatars = [
  { name: '琥珀', hair: '#492f38', coat: '#ab574d' },
  { name: '青葉', hair: '#252f3d', coat: '#3b8b7e' },
  { name: '靛夜', hair: '#33223d', coat: '#7666b1' },
];

export function drawPortrait(canvas, avatar, expression = 'idle') {
  const context = canvas.getContext('2d');
  const colors = { H: avatar.hair, S: '#f8b891', E: '#322032', M: '#9e534c', A: avatar.coat, C: '#ebc49b' };
  context.clearRect(0, 0, canvas.width, canvas.height);
  portrait.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    context.fillStyle = colors[pixel];
    context.fillRect(x, y, 1, 1);
  }));
  if (expression === 'understood' || expression === 'confused') {
    context.fillStyle = colors.M;
    context.fillRect(7, 9, expression === 'understood' ? 3 : 1, 1);
    context.fillRect(expression === 'understood' ? 8 : 7, 10, 1, 1);
  }
  if (expression === 'thinking') {
    context.fillStyle = '#ffe2a8';
    [11, 13, 15].forEach((x) => context.fillRect(x, 2, 1, 1));
  }
}

const artifacts = [
  [
    '.......GGG.......', '......GLLLG......', '.......GGG.......', '.....GGGGGGG.....',
    '...GGLLLLLGGGG...', '..GLLDDDDDDDLGG..', '..GLDDDDRDDDDGG..', '.GLDDDDRRDDDDGGG.',
    '.GLDDDRLBDDDDGGG.', '.GLDDDBBDDDDDGGG.', '..GLDBBDDDDDDGG..', '..GLDDDDDDDDGGG..',
    '...GGLLLLLGGGG...', '.....GGGGGGG.....',
  ],
  [
    '', '........G........', '.......GLG.......', '.......GLG.......',
    '....GGGGGGGGG....', '...GLLLLLLLLLG...', '..GLLRRRRRRRLGG..', '..GLRRRRRRRRLGG..',
    '...GLRRRRRRLGG...', '....GLLLLLGGG....', '.....GGGGGGG.....', '.......GLG.......',
    '.......GLG.......', '.....GGLLLGG.....', '....GGGGGGGGG....',
  ],
  [
    '', '.......GGG.......', '......GLGLG......', '.......GGG.......',
    '.....GGLLLGG.....', '....GLBLBBLGG....', '....GLBLBBLGG....', '....GLBBDBLGG....',
    '...GLBBBBDBLGG...', '..GLLBBBBBBLLGG..', '..GGLLLLLLLGGGG..', '.....GGGGGGG.....',
    '.......GLG.......', '.......GGG.......',
  ],
];

export function drawArtifact(canvas, index) {
  const context = canvas.getContext('2d');
  const colors = { G: '#bc7939', L: '#ffe199', D: '#352346', R: '#ea746c', B: '#75c8bf' };
  context.clearRect(0, 0, canvas.width, canvas.height);
  artifacts[index].forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    context.fillStyle = colors[pixel];
    context.fillRect(x, y + 1, 1, 1);
  }));
}
