import { describe, expect, it } from 'vitest';
import headers from '../../public/_headers?raw';
import page from '../../index.html?raw';
import privacy from '../../public/privacy.html?raw';
import { FEEDBACK_ADDRESS, FEEDBACK_QUESTION, feedbackMailto } from './feedback';

const [source] = Object.values(import.meta.glob<string>('./feedback.ts', { query: '?raw', import: 'default', eager: true }));

describe('feedback link', () => {
  it('is in the footer of the page', () => {
    expect(page.slice(page.indexOf('<footer'))).toMatch(/<button[^>]*data-feedback[^>]*>Feedback<\/button>/);
  });

  it('asks the question', () => {
    expect(FEEDBACK_QUESTION).toBe('What were you trying to do, and what got in your way?');
  });

  it('opens an email with the tool name and an empty template', () => {
    const url = new URL(feedbackMailto('Lab Data Plotter'));
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('contact@tefitzco.com');
    expect(FEEDBACK_ADDRESS).toBe('contact@tefitzco.com');
    // Mail apps do not read "+" as a space, so spaces must be %20.
    expect(url.search).not.toContain('+');
    expect([...url.searchParams.keys()]).toEqual(['subject', 'body']);
    expect(url.searchParams.get('subject')).toBe('Feedback: Lab Data Plotter');
    expect(url.searchParams.get('body')).toBe('What I tried:\r\n\r\n\r\nWhat happened:\r\n\r\n\r\nWhat I expected:\r\n\r\n');
  });

  it('sends nothing by itself and needs no looser security headers', () => {
    expect(source).toContain('initFeedback');
    expect(source).not.toMatch(/fetch\(|sendBeacon|XMLHttpRequest|localStorage|<form|style=/);
    expect(headers).toMatch(/default-src 'self'/);
    expect(headers).not.toMatch(/script-src[^;]*'unsafe-/);
    expect(headers).not.toMatch(/mailto:/);
  });

  it('is on the privacy page, which opens the panel in the tool', () => {
    expect(privacy).toContain('<a href="/#feedback">Feedback</a>');
  });
});
