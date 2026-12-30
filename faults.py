E = 'packages/contracts/errors.ts'
D = 'packages/contracts/feed.ts'
TE = './packages/contracts/errors.test.ts'
TF = './packages/contracts/feed.test.ts'
F = {
  'metadata without the way on is taken': (E, 'errorClass !== "InputInvalid" && !recoveryClasses.some((recovery) => recovery === errorClass);', 'errorClass !== "InputInvalid";', TE),
  'the way on stands as a raw line': (E, '...[...details, ...recovery].map(detailLine)', '...details.map(detailLine), ...recovery.map(({ text }) => text)', TE),
  'a second raw line repeats the way on': (E, '...[...details, ...recovery].map(detailLine)', '...[...details, ...recovery].map(detailLine), ...recovery.map(({ text }) => text)', TE),
  'the text carries a field that the metadata drops': (E, 'JSON.stringify(meta.details)', 'JSON.stringify(error)', TE),
  'the text leaves the way on out': (E, '...[...details, ...recovery].map(detailLine)', '...details.map(detailLine)', TE),
  'the class of a retired log carries a gap': (E, 'const LogRetired = { reason: Schema.Literal("log_retired"), logGeneration: LogGeneration };', 'const LogRetired = { reason: Schema.Literal("log_retired"), logGeneration: LogGeneration, gap: Schema.optionalKey(Gap) };', TE),
  'the way on may be missing': (E, 'const HistoryRestart = { restartFrom: Position };', 'const HistoryRestart = { restartFrom: Schema.optionalKey(Position) };', TE),
  'a number of the log may be zero': (D, 'Schema.Int.check(Schema.isGreaterThan(0))', 'Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))', TF),
  'a sequence may be negative': (D, 'Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))', 'Schema.Int', TF),
  'a size marker may name another reason': (D, 'skipped: Schema.Literal("ResultTooLarge")', 'skipped: Schema.String', TF),
  'a removal may keep a body': (D, 'Schema.Struct({ ...named, removed: Schema.Literal(true) })', 'Schema.Struct({ ...named, removed: Schema.Literal(true), body: Schema.optionalKey(Schema.String) })', TF),
  'an updated item takes a projection': (D, 'entityWith({ _tag: Schema.Literal("updated"), ...at })', 'entityWith({ _tag: Schema.Literal("updated"), ...at, projection: Schema.optionalKey(Schema.String) })', TF),
  'an event lacks its projection': (D, 'projection: Schema.Literals(["applied", "kept"])', 'projection: Schema.optionalKey(Schema.Literals(["applied", "kept"]))', TF),
  'an entity of a snapshot lacks its number': (D, 'entityWith({ sequence: Sequence })', 'entityWith({ sequence: Schema.optionalKey(Sequence) })', TF),
  'a head lacks its delivered place': (D, 'delivered: Schema.NullOr(Position)', 'delivered: Schema.optionalKey(Position)', TF),
  'a gap names no reach': (D, 'Schema.Struct({ through: Position })', 'Schema.Struct({ through: Schema.optionalKey(Position) })', TF),
  'a page takes a head': (D, 'Schema.Union([FeedEvent, FeedUpdated])', 'Schema.Union([FeedEvent, FeedUpdated, Schema.Struct({ _tag: Schema.Literal("head"), head: Position, retained: Position, logGeneration: LogGeneration, delivered: Schema.NullOr(Position) })])', TF),
}
