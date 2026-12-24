// espera: limpio
#include <stdio.h>
int main() {
    int H;
    scanf("%d", &H);
    while (H <= 0) scanf("%d", &H);
    printf("%d\n", H);
}
