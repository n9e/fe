import request from '@/utils/request';
import { getPayloadByUUID } from './services';

jest.mock('@/utils/request', () => ({ __esModule: true, default: jest.fn() }));

test.each(['1717556327133348000', '9007199254740993', 123])('requests the exact payload UUID %s', async (uuid) => {
  (request as jest.Mock).mockResolvedValue({ dat: { content: '{}' } });
  await expect(getPayloadByUUID(uuid)).resolves.toEqual({ content: '{}' });
  expect(request).toHaveBeenLastCalledWith('/api/n9e/builtin-payload', expect.objectContaining({ params: { uuid } }));
});
