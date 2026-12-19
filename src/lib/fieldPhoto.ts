/**
 * A camera photo, shrunk to at most `max` px on its longer side and re-encoded as JPEG, so a visit photo is a few
 * hundred KB on mobile data instead of several MB. Falls back to the original file if the browser can't decode it.
 */
export async function shrinkPhoto(file: File, max = 1600, quality = 0.8): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    return blob ? new File([blob], 'visit.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

export type Fix = { lat: number; lng: number; accuracyM: number };

/** The phone's position, or a message saying why not, in plain words. */
export function locate(): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) { reject(new Error('This browser can\'t share your location.')); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED
        ? 'Location is blocked. Allow location for this site in your browser settings, then try again.'
        : e.code === e.TIMEOUT ? 'Finding your location took too long. Step outside if you can, then try again.' : 'Couldn\'t find your location. Try again.')),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  });
}
