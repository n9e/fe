import { extractDependencies } from './variableDependencies';

test('only configured variables create dependencies, including repeated and formatted references', () => {
  const references = '$cluster $2$1 ${cluster} [[unknown]] ${service:csv} $name';
  expect(extractDependencies(references, new Set(['cluster', 'service']))).toEqual(['cluster', 'service']);
});

test('recognizes variable dependencies inside formatted interpolation expressions', () => {
  expect(extractDependencies('${servers:sql_like_or:description}')).toEqual(['servers']);
  expect(extractDependencies('[[servers:sql_like_and:logs.description]]')).toEqual(['servers']);
  expect(extractDependencies('${servers:customqueryparam:svc:x-}')).toEqual(['servers']);
});
