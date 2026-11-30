// A biblioteca do Google não entra na compilação do iPhone (o botão não existe lá).
module.exports = { dependencies: { '@react-native-google-signin/google-signin': { platforms: { ios: null } } } };
