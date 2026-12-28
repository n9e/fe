import { applyStreamChunk, parseStreamEntry, reportedPageActions, runningStep } from './utils';
import { IAiChatMessage, IAiChatStreamChunk, IAiChatStreamSegment } from './types';

function seg(kind: 'thinking' | 'text', content: string, done: boolean): IAiChatStreamSegment {
  return { kind, content, done };
}

function chunk(type: string, delta?: string): IAiChatStreamChunk {
  return { type, delta };
}

describe('applyStreamChunk', () => {
  describe('同类追加', () => {
    it('thinking 帧追加到未收口 thinking 段', () => {
      const segments = [seg('thinking', '第一步思考', false)];
      const result = applyStreamChunk(segments, chunk('thinking', '第二步思考'));
      expect(result).toEqual([seg('thinking', '第一步思考第二步思考', false)]);
    });

    it('text 帧追加到未收口 text 段', () => {
      const segments = [seg('text', '第一句', false)];
      const result = applyStreamChunk(segments, chunk('text', '第二句'));
      expect(result).toEqual([seg('text', '第一句第二句', false)]);
    });
  });

  describe('类型切换开新段', () => {
    it('thinking 后跟 text → 收口 thinking、开新 text 段', () => {
      const segments = [seg('thinking', '思考内容', false)];
      const result = applyStreamChunk(segments, chunk('text', '正文'));
      expect(result).toEqual([seg('thinking', '思考内容', true), seg('text', '正文', false)]);
    });

    it('text 后跟 thinking → 收口 text、开新 thinking 段', () => {
      const segments = [seg('text', '过渡语', false)];
      const result = applyStreamChunk(segments, chunk('thinking', '新一轮思考'));
      expect(result).toEqual([seg('text', '过渡语', true), seg('thinking', '新一轮思考', false)]);
    });
  });

  describe('step 帧收口', () => {
    it('step 帧收口当前未完成段', () => {
      const segments = [seg('thinking', '第一轮思考', false)];
      const result = applyStreamChunk(segments, chunk('step'));
      expect(result).toEqual([seg('thinking', '第一轮思考', true)]);
    });

    it('step 后 thinking 帧开新段', () => {
      const segments = [seg('thinking', '第一轮思考', true)];
      const result = applyStreamChunk(segments, chunk('thinking', '第二轮思考'));
      expect(result).toEqual([seg('thinking', '第一轮思考', true), seg('thinking', '第二轮思考', false)]);
    });
  });

  describe('连续 step', () => {
    it('连续多个 step 不产生副作用', () => {
      const segments = [seg('thinking', '思考', true)];
      const afterStep1 = applyStreamChunk(segments, chunk('step'));
      const afterStep2 = applyStreamChunk(afterStep1, chunk('step'));
      expect(afterStep2).toEqual([seg('thinking', '思考', true)]);
    });
  });

  describe('空 delta', () => {
    it('空 delta 不追加也不开新段', () => {
      const segments = [seg('thinking', '已有内容', false)];
      const result = applyStreamChunk(segments, { type: 'thinking', delta: '' });
      expect(result).toEqual([seg('thinking', '已有内容', false)]);
    });
  });

  describe('多轮完整序列', () => {
    it('思考₁ → step → 思考₂ → 正文 → response(忽略)', () => {
      let segments: IAiChatStreamSegment[] = [];

      // 第1轮思考
      segments = applyStreamChunk(segments, chunk('thinking', '先查告警规则'));
      expect(segments).toEqual([seg('thinking', '先查告警规则', false)]);

      // step 边界
      segments = applyStreamChunk(segments, chunk('step'));
      expect(segments).toEqual([seg('thinking', '先查告警规则', true)]);

      // 第2轮思考
      segments = applyStreamChunk(segments, chunk('thinking', '结果显示有3条'));
      expect(segments).toEqual([seg('thinking', '先查告警规则', true), seg('thinking', '结果显示有3条', false)]);

      // 正文
      segments = applyStreamChunk(segments, chunk('text', '共有3条规则'));
      expect(segments).toEqual([seg('thinking', '先查告警规则', true), seg('thinking', '结果显示有3条', true), seg('text', '共有3条规则', false)]);

      // response 帧应忽略
      segments = applyStreamChunk(segments, { type: 'response', content: '{"cards":[]}' });
      expect(segments).toEqual([seg('thinking', '先查告警规则', true), seg('thinking', '结果显示有3条', true), seg('text', '共有3条规则', false)]);
    });
  });

  describe('重放幂等', () => {
    it('相同输入多次调用产生相同输出', () => {
      const input: IAiChatStreamSegment[] = [];
      const chunks: IAiChatStreamChunk[] = [chunk('thinking', '思考'), chunk('step'), chunk('text', '回答')];

      const run1 = chunks.reduce((segs, c) => applyStreamChunk(segs, c), input);
      const run2 = chunks.reduce((segs, c) => applyStreamChunk(segs, c), [] as IAiChatStreamSegment[]);
      expect(run1).toEqual(run2);
    });
  });

  describe('空 segments 起始', () => {
    it('从空数组开始收到 thinking 帧', () => {
      const result = applyStreamChunk([], chunk('thinking', '第一段思考'));
      expect(result).toEqual([seg('thinking', '第一段思考', false)]);
    });

    it('从空数组开始收到 step 帧不产生段', () => {
      const result = applyStreamChunk([], chunk('step'));
      expect(result).toEqual([]);
    });
  });
});

describe('parseStreamEntry', () => {
  it('renders only message frames and ends on finish', () => {
    expect(parseStreamEntry('event: start\ndata: null')).toEqual({ finished: false });
    expect(parseStreamEntry('event: not_found\ndata: null')).toEqual({ finished: false });
    expect(parseStreamEntry('data: {"p":"content","v":"up"}')).toEqual({ finished: false, chunk: { type: 'text', delta: 'up', content: 'up' } });
    expect(parseStreamEntry('event: finish\ndata: null')).toEqual({ finished: true });
  });

  it('skips empty and null payloads instead of failing the turn', () => {
    expect(parseStreamEntry('data:')).toEqual({ finished: false });
    expect(parseStreamEntry('data: null')).toEqual({ finished: false });
  });
});

describe('running step and reported actions', () => {
  const t = (key: string) => key;
  const message = (over: Partial<IAiChatMessage>): IAiChatMessage => ({
    chat_id: 'c',
    seq_id: 1,
    query: { content: 'q', page_from: { url: '/x' } },
    is_finish: false,
    response: [],
    ...over,
  });
  const outcome = { ok: true, status: 'ok' as const, action: 'set_metric_query', result: { empty: true, count: 0 } };
  const continuation = { content: '', page_from: { url: '/x' }, page_result: { call_id: 'k1', content: outcome } };

  it('names the step without its trailing dots, and never shows its own placeholder', () => {
    expect(runningStep(message({ cur_step: 'Searching...…' }), t)).toBe('Searching');
    expect(runningStep(message({ cur_step: 'message.generating' }), t)).toBe('dock.understanding');
  });

  it('says it is reviewing until the reply to a page result starts', () => {
    expect(runningStep(message({ query: continuation, cur_step: 'Understanding' }), t)).toBe('dock.reviewing');
    expect(runningStep(message({ query: continuation, cur_step: 'Searching', response: [{ content_type: 'tool_group', content: '' }] }), t)).toBe('Searching');
  });

  it('reads how an action went from the message that reported it', () => {
    expect(reportedPageActions([message({}), message({ seq_id: 2, query: continuation })])).toEqual({ k1: outcome });
    expect(reportedPageActions([message({ query: { ...continuation, page_result: { call_id: 'k2', content: { page: null, actions: [] } } } })])).toEqual({});
  });
});
