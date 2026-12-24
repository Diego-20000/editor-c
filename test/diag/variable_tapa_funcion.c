// espera: E-funcion
// kb: FUN-027
// errores: 1
#include <stdio.h>
int suma(int A, int B) { return A + B; }
int main() {
    int suma = suma(1, 2);
    printf("%d", suma);
}
