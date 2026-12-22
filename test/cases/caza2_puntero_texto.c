#include <stdio.h>
char *G;
int main() {
    int M;
    char *N;
    char A[10] = "hola";
    for (M = 1; M <= 3; M++) {
        switch (M) {
            case 1: N = "enero"; break;
            case 2: N = "febrero"; break;
            default: N = "otro";
        }
        printf("%d %s\n", M, N);
    }
    N = A;
    N[0] = 'H';
    G = "global";
    printf("%s %s %s\n", N, A, G);
    return 0;
}
