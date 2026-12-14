import 'package:flutter/foundation.dart' show FlutterError;
import 'package:flutter/services.dart';

const _buildTimeBaseUrl = String.fromEnvironment('CLINICFLOW_BASE_URL');

/// The public app configuration is bundled as an asset, not a secret store.
/// The only supported field is the public HTTPS server origin.
String parseMobileEnv(String source) {
  String? value;
  for (final raw in source.replaceFirst('\uFEFF', '').split(RegExp(r'\r?\n'))) {
    final line = raw.trim();
    if (line.isEmpty || line.startsWith('#')) continue;
    final equals = line.indexOf('=');
    if (equals <= 0) throw const FormatException('Invalid mobile .env entry.');
    final key = line.substring(0, equals).trim();
    if (key != 'CLINICFLOW_BASE_URL' || value != null) {
      throw const FormatException('Only one CLINICFLOW_BASE_URL entry is allowed.');
    }
    var next = line.substring(equals + 1).trim();
    if (next.length >= 2 &&
        ((next.startsWith('"') && next.endsWith('"')) ||
            (next.startsWith("'") && next.endsWith("'")))) {
      next = next.substring(1, next.length - 1).trim();
    }
    value = next;
  }
  return validateMobileBaseUrl(value ?? '').origin;
}

Uri validateMobileBaseUrl(String input) {
  final uri = Uri.tryParse(input.trim());
  if (uri == null ||
      uri.scheme != 'https' ||
      uri.host.isEmpty ||
      uri.host == 'your_domain' ||
      uri.userInfo.isNotEmpty ||
      uri.hasQuery ||
      uri.hasFragment ||
      !['', '/'].contains(uri.path)) {
    throw ArgumentError('ClinicFlow requires an HTTPS server origin.');
  }
  return uri;
}

/// Optional --dart-define takes priority for CI builds; otherwise read .env.
/// An invalid or absent configuration fails closed instead of using an old server.
Future<String> loadMobileBaseUrl({
  AssetBundle? bundle,
  String? buildTimeValue,
}) async {
  final override = buildTimeValue ?? _buildTimeBaseUrl;
  if (override.trim().isNotEmpty) {
    return validateMobileBaseUrl(override).origin;
  }
  final String content;
  try {
    content = await (bundle ?? rootBundle).loadString('.env');
  } on FlutterError {
    throw const FormatException('Mobile .env is not available.');
  }
  return parseMobileEnv(content);
}
