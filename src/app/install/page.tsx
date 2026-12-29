import PhoneFrame from '@/components/PhoneFrame';
import InstallGuide from '@/components/install/InstallGuide';

/**
 * /install — "Add NEX to your home screen" guide.
 *
 * Reached from the "Add NEX to your home screen" row on
 * /how-nex-works. Previously that row routed to /welcome, which is
 * the guest-splash and did not explain the install path. This route
 * is the honest fulfilment of the row's promise: a short, visual,
 * platform-aware guide.
 *
 * Rendered inside the shared PhoneFrame chassis so the desktop
 * presentation matches /welcome, /how-nex-works and every other
 * mobile-first NEX surface. Mobile drops the bezel naturally.
 */
export default function InstallPage() {
  return (
    <PhoneFrame ariaLabel="Add NEX to your home screen">
      <InstallGuide />
    </PhoneFrame>
  );
}
