import 'package:clinicflow_mobile/api.dart';
import 'package:clinicflow_mobile/main.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  for (final dimensions in [const Size(320, 568), const Size(430, 932), const Size(844, 390)]) {
    testWidgets('iOS sign-in layout at ${dimensions.width}x${dimensions.height}', (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = dimensions;
      addTearDown(() {
        debugDefaultTargetPlatformOverride = null;
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
      // No network calls: test only the layout of the real login widget.
      await tester.pumpWidget(MaterialApp(home: LoginScreen(
        api: ClinicApi(baseUrl: 'https://clinicflow-test.example'), onSuccess: (_) {},
      )));
      await tester.pumpAndSettle();
      expect(find.text('Welcome back'), findsOneWidget);
      expect(find.text('Have an invitation? Register'), findsNothing);
      expect(find.text('New clinic? Register on website'), findsNothing);
      await tester.ensureVisible(find.text('Sign in'));
      expect(tester.takeException(), isNull);
      final password = find.byType(TextFormField).at(1);
      await tester.ensureVisible(password);
      await tester.tap(find.byTooltip('Show password'));
      await tester.pump();
      expect(find.byTooltip('Hide password'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
