import 'package:clinicflow_mobile/models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('only clinic owner and receptionist roles are supported', () {
    for (final role in ['clinic', 'reception', 'super', 'doctor', 'unknown']) {
      final model = Membership.fromJson({
        'id': 'c', 'role': role, 'status': 'Active',
        'subscription': {'status': 'Active'},
      });
      expect(model.supported, role == 'clinic' || role == 'reception');
      expect(model.active, model.supported);
      expect(model.isOwner, role == 'clinic');
    }
  });
  test('expired, missing or suspended clinics are locked', () {
    for (final pair in [('Active', 'Expired'), ('Active', 'No plan'), ('Suspended', 'Active')]) {
      final model = Membership.fromJson({
        'id': 'c', 'role': 'clinic', 'status': pair.$1,
        'subscription': {'status': pair.$2},
      });
      expect(model.active, false);
    }
  });
  test('token preserves shared queue number and state', () {
    final token = QueueToken.fromJson({
      'id': 't', 'number': 4, 'alias': 'Walk-in visitor', 'status': 'Waiting',
    });
    expect(token.number, 4);
    expect(token.status, 'Waiting');
  });
  test('missed and recalled tokens preserve number and call identity', () {
    final missed = QueueToken.fromJson({'id':'same','number':5,'status':'Missed','called_at':100});
    final recalled = QueueToken.fromJson({'id':'same','number':5,'status':'Serving','called_at':200});
    expect(missed.id, recalled.id);
    expect(missed.number, recalled.number);
    expect(missed.status, 'Missed');
    expect(recalled.calledAt, 200);
  });
}
