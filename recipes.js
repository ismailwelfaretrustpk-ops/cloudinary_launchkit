const finish = { fetch_format: 'auto', quality: 'auto' };
const sized = (width, height) => ({ width, height, crop: 'fill', gravity: 'auto' });

export const imageRecipes = {
  'Square post': [sized(1080, 1080), finish],
  'Story': [sized(1080, 1920), finish],
  'AI expanded banner': [{ width: 1600, height: 600, crop: 'pad', background: 'gen_fill' }, finish],
  'Background removed': [{ effect: 'background_removal' }, { fetch_format: 'png' }],
  'Restored': [{ effect: 'gen_restore' }, finish],
  'Titled ad': [sized(1080, 1350),
    { overlay: { font_family: 'Arial', font_size: 70, font_weight: 'bold', text: 'New arrival' }, color: 'white', background: 'black' },
    { flags: 'layer_apply', gravity: 'south', y: 60 }, finish]
};

export const videoRecipes = {
  'Vertical reel': [sized(720, 1280), { quality: 'auto' }],
  '5-second preview': [{ effect: 'preview:duration_5' }, sized(640, 360)],
  'Poster frame': [{ start_offset: 'auto' }, sized(1280, 720)]
};
