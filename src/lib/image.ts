export interface PreparedImage {
  dataUrl: string;
  name: string;
  width: number;
  height: number;
}

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_DIMENSION = 1800;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('That image could not be opened. Try a PNG, JPG, WEBP or GIF.'));
    image.src = url;
  });
}

/**
 * Shrinks and compresses a photo or screenshot so it is fast to send and stays
 * readable for the model. Transparency is flattened onto white.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Use an image file such as PNG, JPG, WEBP or GIF.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('That image is over 20 MB. Use a smaller image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('That image has no readable size. Try another file.');

    const scale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This PC could not prepare the image. Try another file.');

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);

    let quality = 0.9;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 3_600_000 && quality > 0.55) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (dataUrl.length > 6_000_000) {
      throw new Error('That image is too detailed to send. Crop it closer to the problem and try again.');
    }

    return { dataUrl, name: file.name || 'Pasted screenshot', width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
