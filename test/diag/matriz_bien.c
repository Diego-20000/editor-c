// espera: limpio
#include <stdio.h>
#define F 2
int main() {
    int M[F][3] = {{1, 2}, {3}}, T[][2] = {{1, 2}, {3, 4}, {5, 6}};
    printf("%d%d", M[0][0], T[2][1]);
}
