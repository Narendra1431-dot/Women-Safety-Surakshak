import { firebaseService } from '@/services/cloud/firebase.service';

export async function buildAuthorizedHeaders(userId: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-user-id': userId || 'guest_user',
  };
  try {
    const token = await firebaseService.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Proceed with x-user-id when Firebase Auth is not initialized
  }
  return headers;
}
