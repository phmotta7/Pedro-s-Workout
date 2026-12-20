/** Comprime a foto da máquina no próprio celular (redimensiona + JPEG) antes de guardar. */
export async function compressImage(
  file: File,
  maxDim = 1280,
  quality = 0.82,
): Promise<{ blob: Blob; mime: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Escolha um arquivo de imagem.');
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error('Imagem muito grande. Escolha uma foto menor que 30 MB.');
  }

  let source: ImageBitmap | HTMLImageElement;
  let width = 0;
  let height = 0;
  let revokeUrl: string | null = null;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
  } catch {
    const url = URL.createObjectURL(file);
    revokeUrl = url;
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir esta imagem.'));
      el.src = url;
    });
    source = image;
    width = image.naturalWidth;
    height = image.naturalHeight;
  }

  try {
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const outW = Math.max(1, Math.round(width * scale));
    const outH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível processar a imagem neste aparelho.');
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, outW, outH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('Não foi possível comprimir a imagem.'))),
        'image/jpeg',
        quality,
      );
    });
    return { blob, mime: 'image/jpeg' };
  } finally {
    if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) source.close();
    if (revokeUrl) URL.revokeObjectURL(revokeUrl);
  }
}
