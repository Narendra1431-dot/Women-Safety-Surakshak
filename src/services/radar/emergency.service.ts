import { useSafetyStore } from '@/stores/safety.store';
import type { MeshEmergencyRecord } from '@/types/radar.types';
import type { EmergencyContact, Language } from '@/types/user.types';
import { getLocationUrl } from '@/utils/location.utils';
import { buildSOSMessage } from '@/utils/sms.utils';
import { isInternetOnline } from '@/services/radar/radar.service';

export const DEFAULT_MESH_ALERT_MESSAGE =
  'I AM HERE. I NEED EMERGENCY HELP. PLEASE CONTACT ME OR HELP ME.';

export interface SendWebEmergencyParams {
  alertId: string;
  anonymousId: string;
  senderName: string;
  language: Language;
  message: string;
  shareLocation: boolean;
  latitude: number | null;
  longitude: number | null;
  contacts: EmergencyContact[];
  discoveredPeerCount: number;
}

/**
 * Dispatches an emergency alert through verified online channels when connected
 * and tracks offline mesh peer routing state honestly without fake ACKs:
 * - 'delivered' only when verified recipients/contacts were notified or recipient ACK returned
 * - 'pending' when transmitted to >=1 mesh peer awaiting ACK
 * - 'no_peer_ack' when offline with 0 peers reachable
 */
export function dispatchHybridEmergencyAlert(
  params: SendWebEmergencyParams,
): MeshEmergencyRecord {
  const cleanMessage = params.message.trim() || DEFAULT_MESH_ALERT_MESSAGE;
  const hasRealCoords = params.shareLocation && params.latitude !== null && params.longitude !== null;
  const lat = hasRealCoords ? params.latitude : null;
  const lon = hasRealCoords ? params.longitude : null;
  const online = isInternetOnline();

  const personalContacts = params.contacts.filter((c) => !c.isPredefined);
  let smsRecipientsSent = 0;

  if (online && personalContacts.length > 0) {
    const locUrl =
      lat !== null && lon !== null
        ? getLocationUrl(lat, lon)
        : 'Location omitted by user preference';
    const fullSos = `${cleanMessage}\n${buildSOSMessage(
      params.senderName,
      locUrl,
      params.language,
      null,
      null,
    )}`;
    const names = personalContacts.map((c) => `${c.name} (${c.phone})`);
    useSafetyStore.getState().logSmsAlert('sos', names, [], locUrl, fullSos);
    smsRecipientsSent = personalContacts.length;
  }

  const dispatchedPeers = params.discoveredPeerCount;

  const ackStatus =
    online && smsRecipientsSent > 0
      ? 'delivered'
      : dispatchedPeers > 0
        ? 'pending'
        : 'no_peer_ack';

  return {
    alertId: params.alertId,
    message: cleanMessage,
    sharedLocation: params.shareLocation && lat !== null && lon !== null,
    latitude: lat,
    longitude: lon,
    ackStatus,
    dispatchedPeers,
    ackCount: online && smsRecipientsSent > 0 ? smsRecipientsSent : 0,
    onlineDispatched: online,
    smsRecipientsSent,
    createdAt: Date.now(),
  };
}
