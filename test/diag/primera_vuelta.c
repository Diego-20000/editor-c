// espera: limpio
#include <stdio.h>
int main() {
    int I, N, M, K, C;
    for (I = 1; I <= 5; I++) {
        scanf("%d", &N);
        if (I == 1 || N > M) {
            M = N;
            C = 1;
        } else if (N == M) C++;
        if (I == 1) K = N;
        if (N < K) K = N;
    }
    printf("%d %d %d\n", M, C, K);
}
