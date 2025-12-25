### NOTA IMPORTANTE
Nunca correr todos los .controller.ts juntos genera errores en la eliminación correr por separado son pruebas de integración 1 a 1.


### PASOS PARA PRUEBAS UNITARIAS
1. npm install --save-dev jest ts-jest @types/jest
2. npx ts-jest config:init
3. Modificar el package.json con

"scripts": {
  "test": "jest",
}

4. Copiar los test de las Features en una nueva carpeta llamada "tests" subdividida de igual forma, ejemplo: 
-tests
--appointment

5. Colocar la carpeta _mocks_ -prisma.ts en el backend
5. Ejecutar npm test
6. Para pruebas de cada service:
npx jest src/features/"folder de la prueba"/tests/"nombre de la prueba".ts

### PASOS PARA PRUEBAS DE INTEGRACIÓN

1. npm install --save-dev supertest @types/supertest
2. Modificar el server.ts y copiar el app.ts en el backend
3. Copiar el .env.test
4. Ejecutar npm test
5. Para pruebas en cada controller.ts ejecutar npx jest tests/"modulo a probar (locations)"/locations.controller.test.ts

### Extra para covertura

Si se quiere observar la covertura, se utilizará npm test --coverage para una cobertura general

o una cobertura especifica usando
npx jest --coverage --collectCoverageFrom="src/features/"modulo a probar"/**/*.ts"

o para un resumen aun más especifico
npx jest --coverage --collectCoverageFrom="src/features/"modulo a probar"/**/*.ts" --coverageReporters="text-summary"

