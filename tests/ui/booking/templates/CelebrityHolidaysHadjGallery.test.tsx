import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CelebrityHolidaysHadjGallery from '@/components/booking/templates/CelebrityHolidaysHadjGallery';

// Card #757: the hero gallery behaves like the live Celebrity Hajj theme.

const PHOTOS = Array.from({ length: 7 }, (_unused, index) => `https://cdn.test/photo-${index}.jpg`);
const VIDEO_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

// jsdom has no layout: a row of 100px thumbnails, 10px apart, 540px wide.
const THUMB_WIDTH = 100;
const THUMB_STEP = 110;
const ROW_WIDTH = 540;

let scrollToSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  scrollToSpy = vi.fn();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.dataset.testid === 'gallery-thumbs' ? ROW_WIDTH : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(THUMB_WIDTH);
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    const siblings = [...(this.parentElement?.children ?? [])];
    return siblings.indexOf(this) * THUMB_STEP;
  });
  HTMLElement.prototype.scrollTo = scrollToSpy as unknown as typeof HTMLElement.prototype.scrollTo;
});

afterEach(() => {
  vi.restoreAllMocks();
});

function mainPhoto(): HTMLElement {
  return screen.getByAltText('Reisfoto');
}

function srcOf(element: HTMLElement): string {
  return decodeURIComponent(element.getAttribute('src') ?? '');
}

describe('the thumbnails', () => {
  it('shows a thumbnail for every photo, without arrows', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    expect(screen.getAllByRole('button', { name: /^Foto \d+$/ })).toHaveLength(7);
    expect(screen.queryByRole('button', { name: 'Vorige foto' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Volgende foto' })).toBeNull();
  });

  it('marks the active thumbnail by opacity, not by a border', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    const [first, second] = screen.getAllByRole('button', { name: /^Foto \d+$/ });
    expect(first).toHaveStyle({ opacity: '1' });
    expect(second).toHaveStyle({ opacity: '0.4' });
    expect(first.className).not.toMatch(/border/);
  });

  it('shows the photo of the clicked thumbnail', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    await user.click(screen.getByRole('button', { name: 'Foto 3' }));

    expect(srcOf(mainPhoto())).toContain('photo-2.jpg');
  });
});

describe('scrolling the row by a click on an edge thumbnail', () => {
  it('scrolls one step on when the last visible thumbnail is clicked', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    await user.click(screen.getByRole('button', { name: 'Foto 5' }));

    expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ left: THUMB_STEP }));
  });

  it('does not scroll for a thumbnail in the middle', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    await user.click(screen.getByRole('button', { name: 'Foto 3' }));

    expect(scrollToSpy).not.toHaveBeenCalled();
  });
});

describe('swiping the large photo', () => {
  function swipe(deltaX: number) {
    const frame = screen.getByTestId('gallery-main');
    fireEvent.pointerDown(frame, { clientX: 300, pointerId: 1 });
    fireEvent.pointerUp(frame, { clientX: 300 + deltaX, pointerId: 1 });
  }

  it('goes to the next photo on a swipe to the left', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    swipe(-120);

    expect(srcOf(mainPhoto())).toContain('photo-1.jpg');
  });

  it('loops from the first photo back to the last on a swipe to the right', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    swipe(120);

    expect(srcOf(mainPhoto())).toContain('photo-6.jpg');
  });

  it('loops from the last photo to the first', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);
    await user.click(screen.getByRole('button', { name: 'Foto 7' }));

    swipe(-120);

    expect(srcOf(mainPhoto())).toContain('photo-0.jpg');
  });

  it('keeps the photo for a small movement', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    swipe(-10);

    expect(srcOf(mainPhoto())).toContain('photo-0.jpg');
  });

  it('scrolls the row after a swipe to a photo that is out of view', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    swipe(120);

    expect(scrollToSpy).toHaveBeenCalled();
  });
});

describe('the video', () => {
  it('is not an entry without a link', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={null} />);

    expect(screen.queryByRole('button', { name: 'Video' })).toBeNull();
  });

  it('is not an entry for a link that does not parse', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl="javascript:alert(1)" />);

    expect(screen.queryByRole('button', { name: 'Video' })).toBeNull();
  });

  it('is the last entry, with the fourth photo as thumbnail', () => {
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={VIDEO_URL} />);

    const thumbnails = screen.getAllByRole('button', { name: /^(Foto \d+|Video)$/ });
    expect(thumbnails).toHaveLength(8);
    const last = thumbnails[7];
    expect(last).toHaveAccessibleName('Video');
    expect(decodeURIComponent(last.querySelector('img')?.getAttribute('src') ?? '')).toContain(
      'photo-3.jpg',
    );
  });

  it('shows the YouTube frame only while the video entry is shown', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={VIDEO_URL} />);
    expect(screen.queryByTitle('Video van de reis')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Video' }));
    const frame = screen.getByTitle('Video van de reis');
    expect(frame).toHaveAttribute(
      'src',
      'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&controls=1&fs=1',
    );
    expect(frame).toHaveAttribute('allow', 'autoplay; encrypted-media');
    expect(frame).toHaveAttribute('allowfullscreen');

    await user.click(screen.getByRole('button', { name: 'Foto 1' }));
    expect(screen.queryByTitle('Video van de reis')).toBeNull();
  });

  it('is reached by looping past the last photo', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={VIDEO_URL} />);
    await user.click(screen.getByRole('button', { name: 'Foto 7' }));

    const frame = screen.getByTestId('gallery-main');
    act(() => {
      fireEvent.pointerDown(frame, { clientX: 300, pointerId: 1 });
      fireEvent.pointerUp(frame, { clientX: 180, pointerId: 1 });
    });

    expect(screen.getByTitle('Video van de reis')).toBeInTheDocument();
  });

  it('renders the frame with the credentialless attribute', async () => {
    const user = userEvent.setup();
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={VIDEO_URL} />);

    await user.click(screen.getByRole('button', { name: 'Video' }));

    expect(screen.getByTitle('Video van de reis').hasAttribute('credentialless')).toBe(true);
  });

  it('shows the thumbnail and a YouTube link instead of a frame that would be blocked', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('crossOriginIsolated', true);
    // jsdom has no credentialless on iframes, so an isolated page cannot show the frame.
    render(<CelebrityHolidaysHadjGallery photos={PHOTOS} videoUrl={VIDEO_URL} />);

    await user.click(screen.getByRole('button', { name: 'Video' }));

    expect(screen.queryByTitle('Video van de reis')).toBeNull();
    const link = screen.getByRole('link', { name: 'Bekijk de video op YouTube' });
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(srcOf(screen.getByAltText('Reisfoto'))).toContain('photo-3.jpg');
    vi.unstubAllGlobals();
  });
});
