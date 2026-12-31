import { ConfigBuilder, ConfigException } from '../src/index.js';

describe('extendWith', () => {
  const base = new ConfigBuilder<{ db: { host: string } }>().applyStaticConfig({
    db: { host: 'localhost' },
  });
  const service = new ConfigBuilder<{
    port: number;
    names: string[];
    enabled: boolean;
  }>().applyStaticConfig({ port: 8080, names: ['api'] });

  test('preserves defined keys and isolates nested configuration', () => {
    const first = base.extendWith('serviceY', service);
    const second = base.extendWith('serviceZ', service);
    first.loadEnv({ APP_serviceY_port: '5000' }, 'APP', '_');
    first.applyDynamicConfig({ db: { host: 'other' } });
    const cfg = first.buildConfig();
    const port: number = cfg.get('serviceY.port');
    const enabled: boolean | undefined = cfg.serviceY.enabled;
    expect(port).toBe(5000);
    expect(enabled).toBeUndefined();
    expect(cfg.db.host).toBe('other');
    cfg.serviceY.names.push('worker');
    expect(second.get('serviceZ.names')).toEqual(['api']);
    expect(service.get('port')).toBe(8080);
    expect(base.get('db.host')).toBe('localhost');
    expect(base.buildConfig()).not.toHaveProperty('serviceY');
    expect(second.buildConfig()).not.toHaveProperty('serviceY');
    expect(() => cfg.require({ serviceY: { enabled: true } })).toThrow(
      ConfigException,
    );
    // @ts-expect-error A sibling extension is not part of this configuration.
    expect(cfg.get('serviceZ.port')).toBeUndefined();
  });

  test('allows an empty module to load its own settings later', () => {
    const cfg = base
      .extendWith('smtp', new ConfigBuilder<{ port: number }>())
      .applyStaticConfig({ smtp: { port: 25 } })
      .buildConfig();
    const port: number = cfg.smtp.port;
    expect(port).toBe(25);
  });

  test.each(['', 'a.b', 'db', 'get', 'require', '__proto__'])(
    'rejects ambiguous or reserved key %s',
    (name) => {
      expect(() => base.extendWith(name, service)).toThrow(ConfigException);
    },
  );
});
