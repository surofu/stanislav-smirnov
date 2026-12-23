export class MobilePanelState {
	container = $state<HTMLElement | undefined>(undefined);
	key = $state('');
	tocOpen = $state(false);
}

export const mobilePanel = new MobilePanelState();
