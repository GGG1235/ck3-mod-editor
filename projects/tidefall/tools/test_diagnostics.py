import unittest

from diagnostics import category, compare, parse


def line(kind, key):
    return f"[01:02:03][E][jomini_effect.cpp:1181]: {kind} '{key}' is used but is never set. More detail"


class DiagnosticsTest(unittest.TestCase):
    def test_never_collapses_scopes_or_repeats(self):
        data, _ = parse([line('Flag', 'shared')]*2 + [line('Variable', 'shared')])
        after, _ = parse([line('Variable', 'shared')]*2)
        result = compare(after, data)
        self.assertEqual(result['raw'], 2)
        self.assertEqual(result['distinct'], 1)
        self.assertEqual(result['resolved'][0]['kind'], 'Flag')
        self.assertEqual(result['repeat_count_changed'][0]['kind'], 'Variable')

    def test_reports_new_issues_and_unrelated_errors(self):
        old, _ = parse([line('List target', 'battle_poi_list')])
        new, other = parse([line('Event target', 'tf_claimant'),
                            '[00:00:09][E][jomini_script_system.cpp:307]: Script system error!'])
        result = compare(new, old)
        self.assertEqual(result['introduced'][0]['key'], 'tf_claimant')
        self.assertEqual(result['raw_by_group']['Tidefall key'], 1)
        self.assertEqual(sum(other.values()), 1)

    def test_macros_preserved(self):
        self.assertIn('keep', category(('unused', 'Modifier', 'gdp_ancient_craft_books_house_modifier')))

    def test_rejects_missing_or_changed_diagnostics(self):
        with self.assertRaises(ValueError):
            parse([])
        with self.assertRaises(ValueError):
            parse([line('Variable', 'one'), '[01:02:03][E][static_modifier.cpp:256]: unexpected'])


if __name__ == '__main__':
    unittest.main()
