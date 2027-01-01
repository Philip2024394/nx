import CameraCaptureClient from '@/components/call-centre/CameraCaptureClient';

/**
 * /call-centre/camera — standalone camera capture page.
 *
 * Opens the rear-facing camera and lets the user snap a photo that
 * downloads as a JPEG. Chat attachment is handled by the in-chat
 * <CallCentre/> panel instead (which returns the capture via an
 * onCapture callback).
 */
export const dynamic = 'force-dynamic';

export default function CameraCapturePage() {
  return <CameraCaptureClient />;
}
