// espera: W-sin-inicializar
#include <stdio.h>
int main() {
    int I, N, K;
    for (I = 1; I <= 5; I++) {
        scanf("%d", &N);
        if (I == 2) K = N;
        if (N < K) K = N;
    }
    printf("%d\n", K);
}
