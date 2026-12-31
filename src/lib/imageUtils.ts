/**
 * Resizes and center-crops an uploaded image file to a square JPEG data URL
 * strictly under the Firestore user_avatars size ceiling (120,000 chars).
 */
const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB max source file
const MAX_DATA_URL_LENGTH = 115000;
const OUTPUT_SIZE = 256;

export async function processProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image is too large. Please pick a photo smaller than 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side || side <= 0) {
      throw new Error('Selected image has invalid dimensions.');
    }
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported in this browser.');
    }
    // Fill white backdrop so transparent PNGs look clean as JPEGs
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    let quality = 0.84;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > MAX_DATA_URL_LENGTH && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      // Fallback smaller resolution if extremely noisy photo
      const smallCanvas = document.createElement('canvas');
      smallCanvas.width = 160;
      smallCanvas.height = 160;
      const smallCtx = smallCanvas.getContext('2d');
      if (!smallCtx) throw new Error('Unable to compress image.');
      smallCtx.fillStyle = '#f8fafc';
      smallCtx.fillRect(0, 0, 160, 160);
      smallCtx.drawImage(img, sx, sy, side, side, 0, 0, 160, 160);
      dataUrl = smallCanvas.toDataURL('image/jpeg', 0.72);
    }

    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('Could not compress this image sufficiently. Please try a different photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
