import { describe, expect, it } from 'vitest';
import { moderateChatMessage } from '../../src/services/ai/moderation.js';
describe('chat moderation', () => {
    it('allows friendly cricket banter', async () => {
        expect((await moderateChatMessage('What a cover drive by Kohli!')).allowed).toBe(true);
        expect((await moderateChatMessage('India needs 12 off the last over!!')).allowed).toBe(true);
    });
    it('blocks abusive or profane messages', async () => {
        const r1 = await moderateChatMessage('You are such an idiot loser');
        expect(r1.allowed).toBe(false);
        const r2 = await moderateChatMessage('what a fuck moment');
        expect(r2.allowed).toBe(false);
    });
});
