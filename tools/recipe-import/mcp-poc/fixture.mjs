export const fixtureUrl = 'https://recipes.example/fixtures/lemon-rice';
export const fixture = {
  title: 'Fixture Lemon Rice',
  description: 'A synthetic recipe used to test the private importer.',
  author: 'Essex Import Test Fixture',
  originalSourceUrl: fixtureUrl,
  ingredients: ['1 cup long-grain rice', '2 cups water', '1 tablespoon lemon juice'],
  instructions: [{ text: 'Bring the water to a boil, then add the rice.' },
    { text: 'Cover and cook on low until tender. Stir in the lemon juice.' }],
  sources: [{ label: 'Synthetic recipe fixture', url: fixtureUrl }],
  missing: ['Servings and cooking time were not supplied.']
};
