// espera: W-bucle-infinito
#include <stdio.h>
int main() {
    int A = 2, B = 3, S = 0, I;
    for (I = 0; I < 3; I--) {
        S++;
    }
    printf("%d%d%d", A, B, S);
}
