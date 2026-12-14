import 'dart:typed_data';
import 'package:clinicflow_mobile/config.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

class FakeEnvBundle extends CachingAssetBundle {
  FakeEnvBundle(this.source);
  final String source;
  @override
  Future<String> loadString(String key, {bool cache = true}) async {
    expect(key, '.env');
    return source;
  }

  @override
  Future<ByteData> load(String key) async => throw UnimplementedError();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('mobile .env supports comments, CRLF and quoted HTTPS URL', () {
    expect(
      parseMobileEnv('# URL\r\nCLINICFLOW_BASE_URL="https://clinic.example/"\r\n'),
      'https://clinic.example',
    );
  });
  test('empty, insecure, malformed, duplicate and secret entries fail closed', () {
    for (final value in [
      '',
      'CLINICFLOW_BASE_URL=',
      'CLINICFLOW_BASE_URL=http://clinic.example',
      'CLINICFLOW_BASE_URL=https://clinic.example/api',
      'CLINICFLOW_BASE_URL=https://name:secret@clinic.example',
      'CLINICFLOW_BASE_URL=https://clinic.example?x=1',
      'CLINICFLOW_BASE_URL=https://a.example\nCLINICFLOW_BASE_URL=https://b.example',
      'MONGODB_URI=not-for-mobile',
    ]) {
      expect(() => parseMobileEnv(value), throwsA(anyOf(isA<ArgumentError>(), isA<FormatException>())));
    }
  });
  test('asset base URL is read and build-time override takes precedence', () async {
    final bundle = FakeEnvBundle('CLINICFLOW_BASE_URL=https://env.example\n');
    expect(await loadMobileBaseUrl(bundle: bundle, buildTimeValue: ''), 'https://env.example');
    expect(await loadMobileBaseUrl(bundle: bundle, buildTimeValue: 'https://override.example'), 'https://override.example');
  });
}
