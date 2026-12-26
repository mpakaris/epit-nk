// The same "only the owner" sentence for what the screen refuses before asking the server.
// Owner-only controls stay visible to contributors: the click says why nothing happens.

import { AppError } from '@/lib/errors';
import { errorText, reportFailure } from '@/lib/feedbackBus';

const ownerOnlyError = () => new AppError('ownerOnly', { message: errorText('ownerOnly') });

export const tellOwnerOnly = () => reportFailure(ownerOnlyError(), 0);

/** onClickCapture for an owner-only control or area: its own handlers and links never run. */
export function ownerOnlyClick(event) {
  event.preventDefault();
  event.stopPropagation();
  tellOwnerOnly();
}

export function refuseOwnerOnly() {
  const error = ownerOnlyError();
  reportFailure(error);
  throw error;
}
