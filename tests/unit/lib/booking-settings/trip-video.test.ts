import { describe, expect, it } from 'vitest';

import {
  findVideoUrlProblem,
  normalisedVideoUrl,
  readVideoUrl,
  withSavedVideoUrl,
  withVideoDraft,
  withVideoUrl,
  youtubeEmbedUrl,
  youtubeIdOf,
} from '@/lib/booking-settings/trip-video';

const ID = 'dQw4w9WgXcQ';
const SHORT_ID = 'dQw4w9WgXc';

describe('youtubeIdOf accepted forms', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://youtube.com/watch?v=${ID}`],
    [`https://m.youtube.com/watch?v=${ID}`],
    [`http://www.youtube.com/watch?v=${ID}&t=1m`],
    [`https://www.youtube.com/watch?feature=share&v=${ID}`],
    [`https://youtu.be/${ID}`],
    [`https://youtu.be/${ID}?si=abc`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://www.youtube-nocookie.com/embed/${ID}`],
    [`www.youtube.com/watch?v=${ID}`],
    [`  youtu.be/${ID}  `],
  ])('reads the id of %s', (input) => {
    expect(youtubeIdOf(input)).toBe(ID);
  });
});

describe('youtubeIdOf refused forms', () => {
  it.each([
    [''],
    ['   '],
    [`javascript:alert(1)//youtube.com/watch?v=${ID}`],
    [`https://vimeo.com/watch?v=${ID}`],
    [`https://youtube.com.evil.example/watch?v=${ID}`],
    [`https://evil.example/youtube.com/watch?v=${ID}`],
    [`https://notyoutube.com/watch?v=${ID}`],
    [`https://www.youtube.com/watch?v=${SHORT_ID}`],
    [`https://www.youtube.com/watch?v=${ID}x`],
    [`https://youtu.be/${ID}x`],
    [`https://www.youtube.com/watch?v=${SHORT_ID}!`],
    ['https://www.youtube.com/'],
    ['https://www.youtube.com/channel/UC1234567890'],
    ['not a url'],
  ])('refuses %s', (input) => {
    expect(youtubeIdOf(input)).toBeNull();
  });

  it('refuses non-strings', () => {
    expect(youtubeIdOf(undefined)).toBeNull();
    expect(youtubeIdOf({})).toBeNull();
  });
});

describe('normalisedVideoUrl, youtubeEmbedUrl and readVideoUrl', () => {
  it('normalises every form to the watch url', () => {
    expect(normalisedVideoUrl(`https://youtu.be/${ID}?si=x`)).toBe(
      `https://www.youtube.com/watch?v=${ID}`,
    );
  });

  it('returns null for a refused input', () => {
    expect(normalisedVideoUrl('https://evil.example')).toBeNull();
  });

  it('builds the embed url with the player parameters', () => {
    expect(youtubeEmbedUrl(ID)).toBe(
      `https://www.youtube.com/embed/${ID}?autoplay=1&mute=1&controls=1&fs=1`,
    );
  });

  it('reads the stored video url from a config, defensively', () => {
    expect(readVideoUrl({ video_url: `https://www.youtube.com/watch?v=${ID}` })).toBe(
      `https://www.youtube.com/watch?v=${ID}`,
    );
    expect(readVideoUrl({ video_url: 'javascript:alert(1)' })).toBeNull();
    expect(readVideoUrl({ video_url: '' })).toBeNull();
    expect(readVideoUrl({})).toBeNull();
    expect(readVideoUrl(null)).toBeNull();
    expect(readVideoUrl('text')).toBeNull();
  });
});

describe('withVideoUrl', () => {
  it('stores the normalised url and keeps every other key', () => {
    expect(withVideoUrl({ a: 1 }, `https://youtu.be/${ID}`)).toEqual({
      a: 1,
      video_url: `https://www.youtube.com/watch?v=${ID}`,
    });
  });

  it('removes the key for an empty input', () => {
    expect(withVideoUrl({ a: 1, video_url: 'x' }, '  ')).toEqual({ a: 1 });
  });

  it('keeps the config unchanged for a refused input', () => {
    const config = { a: 1, video_url: `https://www.youtube.com/watch?v=${ID}` };
    expect(withVideoUrl(config, 'https://evil.example')).toEqual(config);
  });
});

describe('the dashboard save of the video link', () => {
  it('finds no problem for an empty or accepted link', () => {
    expect(findVideoUrlProblem({})).toBeNull();
    expect(findVideoUrlProblem({ video_url: '  ' })).toBeNull();
    expect(findVideoUrlProblem({ video_url: `https://youtu.be/${ID}` })).toBeNull();
    expect(findVideoUrlProblem(undefined)).toBeNull();
  });

  it('reports a link that is not a YouTube link', () => {
    expect(findVideoUrlProblem({ video_url: 'https://evil.example/x' })).toBe('invalid');
    expect(findVideoUrlProblem({ video_url: 'javascript:alert(1)' })).toBe('invalid');
  });

  it('saves the normalised link and keeps the other keys of the config', () => {
    const payload = {
      slug: 's',
      modal_config_override: { a: 1, video_url: `https://youtu.be/${ID}` },
    };
    expect(withSavedVideoUrl(payload)).toEqual({
      slug: 's',
      modal_config_override: { a: 1, video_url: `https://www.youtube.com/watch?v=${ID}` },
    });
  });

  it('removes an emptied link from the saved config', () => {
    const payload = { modal_config_override: { a: 1, video_url: '   ' } };
    expect(withSavedVideoUrl(payload)).toEqual({ modal_config_override: { a: 1 } });
  });

  it('leaves a payload without a dialog config as it is', () => {
    const payload = { slug: 's' };
    expect(withSavedVideoUrl(payload)).toBe(payload);
  });
});

describe('withVideoDraft', () => {
  it('keeps what is typed, even before it is a valid link, and the other keys', () => {
    expect(withVideoDraft({ a: 1 }, 'https://you')).toEqual({ a: 1, video_url: 'https://you' });
  });

  it('starts from an empty config for a missing one', () => {
    expect(withVideoDraft(undefined, 'x')).toEqual({ video_url: 'x' });
  });
});
