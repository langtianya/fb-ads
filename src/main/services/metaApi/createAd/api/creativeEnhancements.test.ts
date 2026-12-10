import { describe, expect, it } from 'vitest';
import { buildCreateAdEnhancements, buildCreateAdMusic, compareCreateAdEnhancements } from './creativeEnhancements.js';
import type { CreateAdCreative } from './types.js';

describe('API creation enhancements', () => {
  it.each([true, false])('requires explicit music readback instead of audio enrollment: %s', (enabled) => {
    const expected = buildCreateAdEnhancements({ kind: 'image' } as CreateAdCreative, {
      enableRequiredCreativeEnhancements: true, enableAdvancedCreativeEnhancements: enabled
    });
    const music = buildCreateAdMusic({ kind: 'image' } as CreateAdCreative, { enableAdvancedCreativeEnhancements: enabled });
    const actual = { creative_features_spec: { ...expected.creative_features_spec, audio: { enroll_status: 'OPT_IN' } } };
    const key = `asset_feed_spec.audios=${enabled ? 'random' : 'empty'}`;
    if (enabled) expect(compareCreateAdEnhancements(expected, actual, music).unconfirmed).toContain(key);
    else expect(compareCreateAdEnhancements(expected, actual, music).unconfirmed).not.toContain(key);
    expect(compareCreateAdEnhancements(expected, actual, music, music).confirmed).toContain(key);
    expect(compareCreateAdEnhancements(expected, actual, music, { audios: enabled ? [] : [{ type: 'random' }] }).unconfirmed).toContain(key);
  });
  it.each(['image', 'video', 'mixed'] as const)('applies the observed all-on bundle only to image media: %s', (mediaKind) => {
    for (const required of [true, false]) {
      for (const advanced of [true, false]) {
        const result = buildCreateAdEnhancements({ kind: 'flexible', mediaKind } as CreateAdCreative, {
          enableRequiredCreativeEnhancements: required, enableAdvancedCreativeEnhancements: advanced
        });
        expect(result.creative_features_spec).not.toHaveProperty('standard_enhancements');
        expect(result.creative_features_spec.advantage_plus_creative?.enroll_status).toBe(mediaKind === 'image' ? 'OPT_OUT' : undefined);
        expect(result.creative_features_spec).not.toHaveProperty('audio');
        expect(buildCreateAdMusic({ kind: 'flexible', mediaKind } as CreateAdCreative, {
          enableAdvancedCreativeEnhancements: advanced
        })).toEqual(mediaKind === 'video' ? undefined : { audios: advanced ? [{ type: 'random' }] : [] });
        for (const field of ['cv_transformation', 'image_templates', 'show_destination_blurbs']) {
          expect(result.creative_features_spec[field]?.enroll_status).toBe(
            mediaKind === 'image' ? (required && advanced ? 'OPT_IN' : 'OPT_OUT') : undefined
          );
        }
      }
    }
  });
  it('does not equate matching enrollment with verified UI toggles and retains other statuses for diagnosis', () => {
    const expected = buildCreateAdEnhancements({ kind: 'image' } as CreateAdCreative, {
      enableRequiredCreativeEnhancements: true, enableAdvancedCreativeEnhancements: true
    });
    const actual = { creative_features_spec: {
      ...expected.creative_features_spec,
      show_summary: { enroll_status: 'OPT_OUT' },
      invalid: { customizations: { secret: 'must-not-copy' } }
    } };
    const result = compareCreateAdEnhancements(expected, actual);
    expect(result.unconfirmed).toEqual([]);
    expect(result.uiStatus).toBe('not-verified');
    expect(result.actualStatuses).not.toHaveProperty('audio');
    expect(result.actualStatuses.show_summary).toBe('OPT_OUT');
    expect(result.actualStatuses).not.toHaveProperty('invalid');
  });
  it.each(['video', 'image', 'mixed'] as const)('limits feature keys to actual %s media', (mediaKind) => {
    const source = { kind: 'flexible', mediaKind } as CreateAdCreative;
    const spec = buildCreateAdEnhancements(source, { enableRequiredCreativeEnhancements: false, enableAdvancedCreativeEnhancements: true });
    expect(spec.creative_features_spec.inline_comment.enroll_status).toBe('OPT_OUT');
    expect(spec.creative_features_spec.text_optimizations.enroll_status).toBe('OPT_IN');
    expect('video_filtering' in spec.creative_features_spec).toBe(mediaKind !== 'image');
    expect('image_touchups' in spec.creative_features_spec).toBe(mediaKind !== 'video');
    for (const feature of ['add_text_overlay', 'image_animation', 'media_liquidity_animated_image']) {
      expect(spec.creative_features_spec[feature]?.enroll_status).toBe(mediaKind === 'video' ? undefined : 'OPT_IN');
    }
    expect(spec.creative_features_spec.image_brightness_and_contrast?.enroll_status).toBe(mediaKind === 'video' ? undefined : 'OPT_OUT');
    expect(compareCreateAdEnhancements(spec, spec).unconfirmed).toEqual([]);
    expect(compareCreateAdEnhancements(spec, undefined).confirmed).toEqual([]);
    expect(compareCreateAdEnhancements(spec, { creative_features_spec: { inline_comment: { enroll_status: 'OPT_IN' } } }).confirmed).toEqual([]);
  });
});
