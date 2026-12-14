import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'config.dart';

typedef Json = Map<String, dynamic>;
Json object(dynamic value) => value is Map
    ? Map<String, dynamic>.from(value)
    : <String, dynamic>{};
List<Json> objects(dynamic value) =>
    value is List ? value.map(object).toList() : <Json>[];

class ApiException implements Exception {
  const ApiException(this.status, this.message);
  final int status;
  final String message;
  @override
  String toString() => message;
}

class ClinicApi {
  ClinicApi({String? baseUrl, FlutterSecureStorage? secureStorage})
      : _base = validateMobileBaseUrl(baseUrl ?? const String.fromEnvironment(
          'CLINICFLOW_BASE_URL',
          defaultValue: '')),
        _storage = secureStorage ?? const FlutterSecureStorage(
          iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
        ) {
    _http.connectionTimeout = const Duration(seconds: 12);
  }
  final Uri _base;
  final FlutterSecureStorage _storage;
  final HttpClient _http = HttpClient();
  static const _cookie = '__Host-clinicflow_session';
  static final _sessionPattern = RegExp(r'^[a-f0-9]{64}$');
  String? _session;
  String get origin => _base.origin;
  String get _storageKey => 'clinicflow-session:$origin';
  Uri web(String path) => _base.resolve(path);
  String clinicPath(String id, [String suffix = '']) =>
      '/api/clinic/${Uri.encodeComponent(id)}$suffix';

  Future<void> restore() async {
    final value = await _storage.read(key: _storageKey);
    _session = value != null && _sessionPattern.hasMatch(value) ? value : null;
  }
  Future<void> clearSession() async {
    _session = null;
    await _storage.delete(key: _storageKey);
  }

  Future<Json> request(String method, String path, {Json? data}) async {
    final uri = _base.resolve(path);
    if (uri.origin != origin || !uri.path.startsWith('/api/')) {
      throw ArgumentError('Invalid API endpoint');
    }
    try {
      final req = await _http.openUrl(method, uri)
          .timeout(const Duration(seconds: 15));
      // Prevent a redirect from forwarding a login/password or session.
      req.followRedirects = false;
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      req.headers.set(HttpHeaders.contentTypeHeader, 'application/json');
      req.headers.set('Origin', origin);
      if (_session != null) {
        req.headers.set(HttpHeaders.cookieHeader, '$_cookie=$_session');
      }
      if (data != null) req.write(jsonEncode(data));
      final res = await req.close().timeout(const Duration(seconds: 20));
      final raw = await utf8.decoder.bind(res)
          .join().timeout(const Duration(seconds: 20));
      Json result;
      try {
        result = object(jsonDecode(raw));
      } on FormatException {
        throw ApiException(res.statusCode, 'Server returned an unexpected response.');
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        throw ApiException(res.statusCode, result['error']?.toString() ??
            result['message']?.toString() ?? 'Request failed. Try again.');
      }
      for (final cookie in res.cookies) {
        if (cookie.name != _cookie) continue;
        if (_sessionPattern.hasMatch(cookie.value)) {
          // Confirm that Keychain/Keystore actually persisted the session.
          // Fail closed instead of showing a successful sign-in with broken storage.
          try {
            await _storage.write(key: _storageKey, value: cookie.value);
            if (await _storage.read(key: _storageKey) != cookie.value) {
              throw StateError('Session storage verification failed');
            }
            _session = cookie.value;
          } catch (_) {
            _session = null;
            try { await _storage.delete(key: _storageKey); } catch (_) {}
            throw const ApiException(0, 'Secure login storage unavailable. Unlock your device and try again.');
          }
        } else if (cookie.value.isEmpty) {
          await clearSession();
        }
      }
      return result;
    } on SocketException {
      throw const ApiException(0, 'No connection. Check your internet.');
    } on TimeoutException {
      throw const ApiException(0, 'Request timed out. Refresh before retrying a queue action.');
    } on HandshakeException {
      throw const ApiException(0, 'Secure server connection failed.');
    } on HttpException {
      throw const ApiException(0, 'Network request failed. Try again.');
    }
  }

  Future<Json> get(String path) => request('GET', path);
  Future<Json> post(String path, [Json data = const {}]) =>
      request('POST', path, data: data);
  Future<Json> patch(String path, Json data) =>
      request('PATCH', path, data: data);

  Future<Json> me() async {
    final data = await get('/api/me');
    if (data['user'] == null) await clearSession();
    return data;
  }
  Future<Json> login(String email, String password) async {
    await clearSession();
    await post('/api/auth/login', {'email': email, 'password': password});
    if (_session == null) throw const ApiException(401, 'Session was not received.');
    return me();
  }
  Future<Json> register(String email, String password, String invite) async {
    await clearSession();
    await post('/api/auth/register', {
      'email': email, 'password': password, 'inviteCode': invite,
    });
    if (_session == null) throw const ApiException(401, 'Session was not received.');
    return me();
  }
  Future<void> logout() async {
    try {
      await post('/api/auth/logout');
    } finally {
      await clearSession();
    }
  }
}
