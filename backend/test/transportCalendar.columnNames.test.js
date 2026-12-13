jest.mock('../src/config/db.js', () => ({
  query: jest.fn()
}));

const pool = require('../src/config/db.js');
const { isTransportDay } = require('../src/services/transportCalendar.service');

describe('transportCalendar.service schema columns', () => {
  beforeEach(() => {
    pool.query.mockReset();
  });

  test('checks holiday overrides using override_date', async () => {
    pool.query.mockResolvedValueOnce([[{ transport_enabled: 0 }], []]);

    await expect(isTransportDay('2026-12-13')).resolves.toEqual({
      transportEnabled: false,
      source: 'holiday_override'
    });
    expect(pool.query).toHaveBeenCalledWith(
      'SELECT * FROM holiday_overrides WHERE override_date = ? LIMIT 1',
      ['2026-12-13']
    );
  });

  test('checks special transport days using special_date', async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[{ transport_enabled: 1 }], []]);

    await expect(isTransportDay('2026-12-13')).resolves.toEqual({
      transportEnabled: true,
      source: 'special_transport_day'
    });
    expect(pool.query).toHaveBeenNthCalledWith(
      2,
      'SELECT * FROM special_transport_days WHERE special_date = ? LIMIT 1',
      ['2026-12-13']
    );
  });
});
